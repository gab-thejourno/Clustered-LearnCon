import 'dotenv/config';
import express, { type Request as ExpressRequest, type Response as ExpressResponse } from 'express';
import fs from 'fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import path from 'path';
import { Readable } from 'stream';
import { handleApiRequest } from './functions/api/_router.ts';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  LocalObjectStore,
  PagesEnv,
} from './functions/api/_types.ts';

function createLocalD1Database(): D1Database {
  const dataDir = path.resolve(process.cwd(), 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'convergence.db');
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  const schemaSql = fs.readFileSync(path.resolve(process.cwd(), 'schema.sql'), 'utf8');
  sqlite.exec(schemaSql);

  const makeStatement = (sql: string, boundArgs: unknown[] = []): D1PreparedStatement => ({
    bind(...values: unknown[]): D1PreparedStatement {
      return makeStatement(sql, values);
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const stmt = sqlite.prepare(sql);
      const row = stmt.get(...(boundArgs as SQLInputValue[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      const plain = { ...row };
      if (colName) {
        return (plain[colName] as T) ?? null;
      }
      return plain as T;
    },
    async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
      const stmt = sqlite.prepare(sql);
      const info = stmt.run(...(boundArgs as SQLInputValue[]));
      return {
        results: [],
        success: true,
        meta: {
          changes: Number(info.changes),
          last_row_id: Number(info.lastInsertRowid),
        },
      };
    },
    async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
      const stmt = sqlite.prepare(sql);
      const rows = stmt.all(...(boundArgs as SQLInputValue[])) as Array<Record<string, unknown>>;
      return {
        results: rows.map((r) => ({ ...r }) as T),
        success: true,
        meta: {},
      };
    },
  });

  return {
    prepare(query: string): D1PreparedStatement {
      return makeStatement(query);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = [];
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        for (const stmt of statements) {
          results.push(await stmt.run<T>());
        }
        sqlite.exec('COMMIT');
        return results;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

function createLocalObjectStore(): LocalObjectStore {
  const root = path.resolve(process.cwd(), 'data', 'uploads');

  const resolveSafe = (key: string): string => {
    const resolved = path.resolve(root, key);
    if (!resolved.startsWith(root + path.sep)) {
      throw new Error('Path traversal rejected');
    }
    return resolved;
  };

  const inferMime = (key: string): string => {
    const ext = path.extname(key).toLowerCase();
    const map: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
    };
    return map[ext] || 'application/octet-stream';
  };

  return {
    async put(key: string, data: ArrayBuffer): Promise<void> {
      const filePath = resolveSafe(key);
      await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
      await fs.promises.writeFile(filePath, Buffer.from(data));
    },
    async get(key: string, rangeHeader?: string | null): Promise<Response | null> {
      const filePath = resolveSafe(key);
      if (!fs.existsSync(filePath)) return null;
      const stat = await fs.promises.stat(filePath);
      const total = stat.size;
      const mime = inferMime(key);

      if (rangeHeader) {
        const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
        if (match) {
          const start = Math.min(Number(match[1]), Math.max(0, total - 1));
          const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
          const nodeStream = fs.createReadStream(filePath, { start, end });
          const webStream = Readable.toWeb(nodeStream) as ReadableStream;
          return new Response(webStream, {
            status: 206,
            headers: {
              'Content-Type': mime,
              'Accept-Ranges': 'bytes',
              'Content-Range': `bytes ${start}-${end}/${total}`,
              'Content-Length': String(end - start + 1),
            },
          });
        }
      }

      const nodeStream = fs.createReadStream(filePath);
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;
      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': mime,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(total),
        },
      });
    },
    async del(key: string): Promise<void> {
      const filePath = resolveSafe(key);
      if (fs.existsSync(filePath)) {
        await fs.promises.unlink(filePath);
      }
    },
  };
}

function readNodeRequestBody(req: ExpressRequest): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function startServer() {
  const localDb = createLocalD1Database();
  const localStore = createLocalObjectStore();

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  app.set('trust proxy', 1);

  app.all('/api/*', async (req: ExpressRequest, res: ExpressResponse) => {
    try {
      const protocol = req.protocol || 'http';
      const host = req.get('host') || `localhost:${PORT}`;
      const fullUrl = `${protocol}://${host}${req.originalUrl}`;

      const headers = new Headers();
      for (const [key, val] of Object.entries(req.headers)) {
        if (typeof val === 'string') {
          headers.set(key, val);
        } else if (Array.isArray(val)) {
          headers.set(key, val.join(', '));
        }
      }
      if (!headers.has('x-forwarded-for') && req.ip) {
        headers.set('x-forwarded-for', req.ip);
      }

      const method = req.method.toUpperCase();
      const hasBody = method !== 'GET' && method !== 'HEAD';
      const rawBody = hasBody ? await readNodeRequestBody(req) : undefined;

      const webReq = new Request(fullUrl, {
        method,
        headers,
        body: rawBody && rawBody.length > 0 ? new Uint8Array(rawBody) : undefined,
      });

      const env: PagesEnv = {
        DB: localDb,
        ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
        ADMIN_PASSCODE: process.env.ADMIN_PASSCODE,
        SESSION_SECRET: process.env.SESSION_SECRET,
        R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
        R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
        R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
        R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
        R2_PUBLIC_URL: process.env.R2_PUBLIC_URL,
      };

      const webRes = await handleApiRequest(webReq, env, localStore);

      res.status(webRes.status);
      webRes.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });

      if (webRes.body) {
        const nodeReadable = Readable.fromWeb(
          webRes.body as unknown as import('stream/web').ReadableStream
        );
        nodeReadable.pipe(res);
      } else {
        res.end();
      }
    } catch (err) {
      console.error('Local API bridge error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unexpected server error.' });
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cluster 4 Convergence server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
