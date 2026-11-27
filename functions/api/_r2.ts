import type { LocalObjectStore, PagesEnv } from './_types.ts';

export type StoragePrefix = 'photos';

const ALLOWED_PREFIXES: readonly string[] = ['photos'];
const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

const encoder = new TextEncoder();

export interface R2Config {
  enabled: boolean;
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

export function getR2Config(env: PagesEnv): R2Config {
  const accountId = env.R2_ACCOUNT_ID?.trim() || '';
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim() || '';
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim() || '';
  const bucketName = env.R2_BUCKET_NAME?.trim() || '';
  const publicUrl = env.R2_PUBLIC_URL?.trim().replace(/\/+$/, '') || '';

  return {
    enabled: Boolean(accountId && accessKeyId && secretAccessKey && bucketName),
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
  };
}

export function getStorageStatus(env: PagesEnv): {
  mode: 'r2' | 'local';
  r2BucketName: string | null;
} {
  const cfg = getR2Config(env);
  const usingR2 = Boolean(env.R2_BUCKET || cfg.enabled);
  return {
    mode: usingR2 ? 'r2' : 'local',
    r2BucketName: usingR2 ? cfg.bucketName || 'R2_BUCKET' : null,
  };
}

export function isValidStorageKey(key: string): boolean {
  if (!key || key.includes('..') || key.startsWith('/') || key.includes('\\')) {
    return false;
  }
  return ALLOWED_PREFIXES.some((prefix) => key.startsWith(`${prefix}/`));
}

export function extractR2KeyFromUrl(rawUrl: string, publicUrl = ''): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const trimmedPublic = publicUrl.trim().replace(/\/+$/, '');
    const matchesPublicUrl = Boolean(trimmedPublic && rawUrl.startsWith(trimmedPublic));
    const isR2Domain = host.endsWith('.r2.dev') || host.endsWith('.r2.cloudflarestorage.com');
    const pathname = parsed.pathname.replace(/^\/+/, '');

    if (matchesPublicUrl && trimmedPublic) {
      const prefixPath = new URL(trimmedPublic).pathname.replace(/^\/+|\/+$/g, '');
      let rel = pathname;
      if (prefixPath && rel.startsWith(`${prefixPath}/`)) {
        rel = rel.slice(prefixPath.length + 1);
      }
      return rel || null;
    }

    if (isR2Domain) {
      // Strip optional bucket prefix for r2.cloudflarestorage.com/<bucket>/photos/...
      const photosIdx = pathname.indexOf('photos/');
      if (photosIdx >= 0) {
        return pathname.slice(photosIdx);
      }
      return pathname || null;
    }

    if (pathname.startsWith('photos/')) {
      return pathname;
    }
  } catch {
    return null;
  }
  return null;
}

export function buildMediaAccessUrl(env: PagesEnv, key: string, download = false): string {
  if (!key) return '';

  // Explicitly embedded external image URL
  if (key.startsWith('embed:')) {
    return key.slice('embed:'.length);
  }

  // Legacy URL stored directly in D1: rewrite R2 / r2.dev URLs to /api/media/...
  if (key.startsWith('https://') || key.startsWith('http://')) {
    const cfg = getR2Config(env);
    const extracted = extractR2KeyFromUrl(key, cfg.publicUrl);
    if (extracted) {
      const encoded = extracted
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');
      return download ? `/api/media/${encoded}?download=1` : `/api/media/${encoded}`;
    }
    return key;
  }

  const encodedKey = key
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return download ? `/api/media/${encodedKey}?download=1` : `/api/media/${encodedKey}`;
}

export function inferMimeFromKey(key: string): string {
  const clean = key.split('?')[0].toLowerCase();
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.gif')) return 'image/gif';
  if (clean.endsWith('.svg')) return 'image/svg+xml';
  if (clean.endsWith('.pdf')) return 'application/pdf';
  return 'application/octet-stream';
}

function sanitizeFilename(filename: string): string {
  const dotIdx = filename.lastIndexOf('.');
  const rawExt = dotIdx >= 0 ? filename.slice(dotIdx) : '';
  const rawBase = dotIdx >= 0 ? filename.slice(0, dotIdx) : filename;
  const ext = rawExt.toLowerCase().replace(/[^a-z0-9.]/g, '');
  const base = rawBase
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'photo'}${ext}`;
}

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256Hex(data: ArrayBuffer | string): Promise<string> {
  const bytes = typeof data === 'string' ? encoder.encode(data) : data;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return toHex(digest);
}

async function hmacRaw(keyBytes: BufferSource, message: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return crypto.subtle.sign('HMAC', key, encoder.encode(message));
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

async function signedR2Fetch(
  cfg: R2Config,
  method: 'GET' | 'PUT' | 'DELETE',
  key: string,
  options?: {
    body?: ArrayBuffer;
    contentType?: string;
    rangeHeader?: string | null;
  }
): Promise<Response> {
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const encodedPath = `/${encodeRfc3986(cfg.bucketName)}/${key
    .split('/')
    .map(encodeRfc3986)
    .join('/')}`;
  const url = `https://${host}${encodedPath}`;

  const now = new Date();
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const amzDate = `${iso.slice(0, 15)}Z`;
  const dateStamp = amzDate.slice(0, 8);

  const payloadHash = options?.body ? await sha256Hex(options.body) : EMPTY_SHA256;

  const headerMap = new Map<string, string>();
  headerMap.set('host', host);
  headerMap.set('x-amz-content-sha256', payloadHash);
  headerMap.set('x-amz-date', amzDate);
  if (options?.contentType) {
    headerMap.set('content-type', options.contentType);
  }
  if (options?.rangeHeader) {
    headerMap.set('range', options.rangeHeader);
  }

  const sortedNames = Array.from(headerMap.keys()).sort();
  const canonicalHeaders = sortedNames.map((name) => `${name}:${headerMap.get(name)}\n`).join('');
  const signedHeaders = sortedNames.join(';');

  const canonicalRequest = [
    method,
    encodedPath,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = await hmacRaw(encoder.encode(`AWS4${cfg.secretAccessKey}`), dateStamp);
  const kRegion = await hmacRaw(kDate, 'auto');
  const kService = await hmacRaw(kRegion, 's3');
  const kSigning = await hmacRaw(kService, 'aws4_request');
  const signature = toHex(await hmacRaw(kSigning, stringToSign));

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const fetchHeaders = new Headers();
  fetchHeaders.set('x-amz-content-sha256', payloadHash);
  fetchHeaders.set('x-amz-date', amzDate);
  fetchHeaders.set('Authorization', authorization);
  if (options?.contentType) {
    fetchHeaders.set('Content-Type', options.contentType);
  }
  if (options?.rangeHeader) {
    fetchHeaders.set('Range', options.rangeHeader);
  }

  return fetch(url, {
    method,
    headers: fetchHeaders,
    body: options?.body,
  });
}

export async function uploadPhotoObject(
  env: PagesEnv,
  localStore: LocalObjectStore | undefined,
  params: {
    buffer: ArrayBuffer;
    originalFilename: string;
    mimeType: string;
  }
): Promise<{ key: string; url: string }> {
  const safeName = sanitizeFilename(params.originalFilename);
  const key = `photos/${crypto.randomUUID()}-${safeName}`;

  if (env.R2_BUCKET) {
    await env.R2_BUCKET.put(key, params.buffer, {
      httpMetadata: { contentType: params.mimeType },
    });
    return { key, url: buildMediaAccessUrl(env, key) };
  }

  const cfg = getR2Config(env);
  if (cfg.enabled) {
    const res = await signedR2Fetch(cfg, 'PUT', key, {
      body: params.buffer,
      contentType: params.mimeType,
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(
        `Cloudflare R2 upload failed (${res.status})${detail ? `: ${detail.slice(0, 140)}` : ''}`
      );
    }
    return { key, url: buildMediaAccessUrl(env, key) };
  }

  if (localStore) {
    await localStore.put(key, params.buffer, params.mimeType);
    return { key, url: buildMediaAccessUrl(env, key) };
  }

  throw new Error(
    'Cloudflare R2 is not configured. Bind R2_BUCKET or set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME.'
  );
}

export async function deletePhotoObject(
  env: PagesEnv,
  localStore: LocalObjectStore | undefined,
  key: string
): Promise<void> {
  if (!key || !isValidStorageKey(key)) return;

  if (env.R2_BUCKET) {
    try {
      await env.R2_BUCKET.delete(key);
    } catch {
      // Best-effort R2 binding cleanup
    }
  }

  const cfg = getR2Config(env);
  if (cfg.enabled) {
    try {
      await signedR2Fetch(cfg, 'DELETE', key);
    } catch {
      // Best-effort R2 S3 cleanup
    }
    return;
  }

  if (localStore) {
    await localStore.del(key);
  }
}

export async function readPhotoResponse(
  env: PagesEnv,
  localStore: LocalObjectStore | undefined,
  key: string,
  rangeHeader: string | null,
  download: boolean,
  cacheControl = 'public, max-age=31536000'
): Promise<Response | null> {
  if (!isValidStorageKey(key)) {
    return null;
  }

  const rawName = key.split('/').pop() || 'photo';
  const filename = rawName.replace(/^[0-9a-f-]+-/i, '').replace(/"/g, '') || 'photo';
  const fallbackMime = inferMimeFromKey(key);

  if (env.R2_BUCKET) {
    const object = await env.R2_BUCKET.get(key);
    if (object) {
      const headers = new Headers();
      if (object.writeHttpMetadata) {
        object.writeHttpMetadata(headers);
      }
      if (!headers.get('Content-Type')) {
        headers.set('Content-Type', object.httpMetadata?.contentType || fallbackMime);
      }
      headers.set('Cache-Control', cacheControl);
      headers.set('Accept-Ranges', 'bytes');
      headers.set(
        'Content-Disposition',
        `${download ? 'attachment' : 'inline'}; filename="${filename}"`
      );
      headers.set('X-Content-Type-Options', 'nosniff');
      if (typeof object.size === 'number') {
        headers.set('Content-Length', String(object.size));
      }
      return new Response(object.body, {
        status: 200,
        headers,
      });
    }
  }

  const cfg = getR2Config(env);
  if (cfg.enabled) {
    const upstream = await signedR2Fetch(cfg, 'GET', key, { rangeHeader });
    if (upstream.status === 404) {
      return null;
    }
    if (!upstream.ok && upstream.status !== 206) {
      return null;
    }

    const upstreamType = upstream.headers.get('content-type');
    const contentType =
      upstreamType && upstreamType !== 'application/octet-stream' ? upstreamType : fallbackMime;

    const headers = new Headers();
    headers.set('Content-Type', contentType);
    headers.set('Cache-Control', cacheControl);
    headers.set('Accept-Ranges', 'bytes');
    headers.set(
      'Content-Disposition',
      `${download ? 'attachment' : 'inline'}; filename="${filename}"`
    );
    headers.set('X-Content-Type-Options', 'nosniff');

    const contentLen = upstream.headers.get('content-length');
    if (contentLen) headers.set('Content-Length', contentLen);
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) headers.set('Content-Range', contentRange);

    return new Response(upstream.body, {
      status: upstream.status,
      headers,
    });
  }

  if (localStore) {
    const res = await localStore.get(key, rangeHeader);
    if (!res) return null;
    const headers = new Headers(res.headers);
    if (!headers.get('Content-Type')) {
      headers.set('Content-Type', fallbackMime);
    }
    headers.set('Cache-Control', cacheControl);
    headers.set(
      'Content-Disposition',
      `${download ? 'attachment' : 'inline'}; filename="${filename}"`
    );
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(res.body, { status: res.status, headers });
  }

  return null;
}
