import { isValidStorageKey, readPhotoResponse } from '../_r2.ts';
import type { PagesEventContext } from '../_types.ts';

function extractMediaKey(context: PagesEventContext): string {
  const paramPath = context.params?.path;
  if (Array.isArray(paramPath) && paramPath.length > 0) {
    return paramPath
      .map((seg) => {
        try {
          return decodeURIComponent(seg);
        } catch {
          return seg;
        }
      })
      .join('/');
  }
  if (typeof paramPath === 'string' && paramPath.trim()) {
    try {
      return decodeURIComponent(paramPath.trim());
    } catch {
      return paramPath.trim();
    }
  }

  const url = new URL(context.request.url);
  const raw = url.pathname.replace(/^\/api\/media\/+/, '');
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function onRequest(context: PagesEventContext): Promise<Response> {
  const method = context.request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const key = extractMediaKey(context);
  if (!isValidStorageKey(key)) {
    return new Response(JSON.stringify({ error: 'Invalid media path' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const url = new URL(context.request.url);
  const download = url.searchParams.get('download') === '1';

  const fileRes = await readPhotoResponse(
    context.env,
    undefined,
    key,
    context.request.headers.get('range'),
    download,
    'public, max-age=31536000'
  );

  if (!fileRes) {
    return new Response(JSON.stringify({ error: 'Media file not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  if (method === 'HEAD') {
    return new Response(null, {
      status: fileRes.status,
      headers: fileRes.headers,
    });
  }

  return fileRes;
}
