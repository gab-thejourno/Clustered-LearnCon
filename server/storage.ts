import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Readable } from 'stream';

export type StoragePrefix =
  | 'photos'
  | 'videos'
  | 'documents'
  | 'resolutions/adopted'
  | 'resolutions/deliberation';

const ALLOWED_PREFIXES: readonly StoragePrefix[] = [
  'photos',
  'videos',
  'documents',
  'resolutions/adopted',
  'resolutions/deliberation',
];

const LOCAL_UPLOAD_ROOT = path.resolve(process.cwd(), 'data', 'uploads');

function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() || '';
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || '';
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || '';
  const bucketName = process.env.R2_BUCKET_NAME?.trim() || '';
  const publicUrl = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, '') || '';

  const enabled = Boolean(accountId && accessKeyId && secretAccessKey && bucketName);
  return { enabled, accountId, accessKeyId, secretAccessKey, bucketName, publicUrl };
}

let cachedS3Client: S3Client | null = null;
let cachedConfigKey = '';

function getS3Client(): { client: S3Client; bucketName: string; publicUrl: string } | null {
  const cfg = getR2Config();
  if (!cfg.enabled) {
    return null;
  }
  const key = `${cfg.accountId}:${cfg.accessKeyId}:${cfg.bucketName}`;
  if (!cachedS3Client || cachedConfigKey !== key) {
    cachedS3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
    cachedConfigKey = key;
  }
  return { client: cachedS3Client, bucketName: cfg.bucketName, publicUrl: cfg.publicUrl };
}

export function getStorageStatus(): { mode: 'r2' | 'local'; r2BucketName: string | null } {
  const cfg = getR2Config();
  return {
    mode: cfg.enabled ? 'r2' : 'local',
    r2BucketName: cfg.enabled ? cfg.bucketName : null,
  };
}

function sanitizeFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const base = path
    .basename(filename, path.extname(filename))
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'file'}${ext}`;
}

export function isValidStorageKey(key: string): boolean {
  if (!key || key.includes('..') || key.startsWith('/') || key.includes('\\')) {
    return false;
  }
  return ALLOWED_PREFIXES.some((prefix) => key.startsWith(`${prefix}/`));
}

function resolveLocalPath(key: string): string {
  if (!isValidStorageKey(key)) {
    throw new Error('Invalid storage key');
  }
  const resolved = path.resolve(LOCAL_UPLOAD_ROOT, key);
  if (!resolved.startsWith(LOCAL_UPLOAD_ROOT + path.sep)) {
    throw new Error('Path traversal rejected');
  }
  return resolved;
}

export function buildMediaAccessUrl(key: string, download = false): string {
  if (!key) return '';
  const cfg = getR2Config();
  if (cfg.enabled && cfg.publicUrl && !download) {
    return `${cfg.publicUrl}/${key}`;
  }
  const params = new URLSearchParams({ key });
  if (download) {
    params.set('download', '1');
  }
  return `/api/storage/file?${params.toString()}`;
}

export async function uploadObject(params: {
  prefix: StoragePrefix;
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
}): Promise<{ key: string; url: string }> {
  const safeName = sanitizeFilename(params.originalFilename);
  const uniqueId = crypto.randomUUID();
  const key = `${params.prefix}/${uniqueId}-${safeName}`;

  const r2 = getS3Client();
  if (r2) {
    await r2.client.send(
      new PutObjectCommand({
        Bucket: r2.bucketName,
        Key: key,
        Body: params.buffer,
        ContentType: params.mimeType,
      })
    );
    return { key, url: buildMediaAccessUrl(key) };
  }

  const localPath = resolveLocalPath(key);
  await fs.promises.mkdir(path.dirname(localPath), { recursive: true });
  await fs.promises.writeFile(localPath, params.buffer);
  return { key, url: buildMediaAccessUrl(key) };
}

export async function deleteObject(key: string): Promise<void> {
  if (!key || !isValidStorageKey(key)) return;

  const r2 = getS3Client();
  if (r2) {
    try {
      await r2.client.send(
        new DeleteObjectCommand({
          Bucket: r2.bucketName,
          Key: key,
        })
      );
    } catch {
      // Best-effort cleanup on object deletion
    }
    return;
  }

  try {
    const localPath = resolveLocalPath(key);
    if (fs.existsSync(localPath)) {
      await fs.promises.unlink(localPath);
    }
  } catch {
    // Best-effort cleanup
  }
}

export async function readObjectStream(
  key: string,
  rangeHeader?: string
): Promise<{
  stream: Readable;
  contentType: string;
  contentLength: number;
  totalLength: number;
  range?: { start: number; end: number };
} | null> {
  if (!isValidStorageKey(key)) {
    return null;
  }

  const r2 = getS3Client();
  if (r2) {
    try {
      const response = await r2.client.send(
        new GetObjectCommand({
          Bucket: r2.bucketName,
          Key: key,
          Range: rangeHeader || undefined,
        })
      );
      if (!response.Body) return null;
      const totalLength = response.ContentLength ?? 0;
      let range: { start: number; end: number } | undefined;
      let parsedTotal = totalLength;
      if (response.ContentRange) {
        const match = /bytes (\d+)-(\d+)\/(\d+)/.exec(response.ContentRange);
        if (match) {
          range = { start: Number(match[1]), end: Number(match[2]) };
          parsedTotal = Number(match[3]);
        }
      }
      return {
        stream: response.Body as Readable,
        contentType: response.ContentType || 'application/octet-stream',
        contentLength: response.ContentLength ?? 0,
        totalLength: parsedTotal,
        range,
      };
    } catch {
      return null;
    }
  }

  const localPath = resolveLocalPath(key);
  if (!fs.existsSync(localPath)) {
    return null;
  }
  const stat = await fs.promises.stat(localPath);
  const totalLength = stat.size;
  const contentType = inferMimeFromKey(key);

  if (rangeHeader) {
    const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
    if (match) {
      const start = Math.min(Number(match[1]), Math.max(0, totalLength - 1));
      const end = match[2]
        ? Math.min(Number(match[2]), totalLength - 1)
        : totalLength - 1;
      const chunkSize = end - start + 1;
      return {
        stream: fs.createReadStream(localPath, { start, end }),
        contentType,
        contentLength: chunkSize,
        totalLength,
        range: { start, end },
      };
    }
  }

  return {
    stream: fs.createReadStream(localPath),
    contentType,
    contentLength: totalLength,
    totalLength,
  };
}

function inferMimeFromKey(key: string): string {
  const ext = path.extname(key).toLowerCase();
  const map: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.pdf': 'application/pdf',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.txt': 'text/plain; charset=utf-8',
  };
  return map[ext] || 'application/octet-stream';
}
