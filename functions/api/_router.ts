import { parseGoogleDriveUrl } from '../../src/lib/gdrive.ts';
import {
  DEFAULT_SITE_CONTENT,
  OPTIONAL_SITE_CONTENT_KEYS,
  SITE_CONTENT_KEYS,
  type SiteContent,
} from '../../src/lib/siteContent.ts';
import {
  extractYouTubeIdFromMediaKey,
  parseYouTubeUrl,
} from '../../src/lib/youtube.ts';
import type {
  AdminOverview,
  Category,
  PendingSubmission,
  PublicStats,
  ResolutionItem,
  UploadItem,
} from '../../src/types.ts';
import {
  authenticateRequest,
  checkLoginRateLimit,
  clearLoginRateLimit,
  getAdminPasswordEnv,
  getAuthRecord,
  hashPassword,
  issueSessionToken,
  verifyAdminPassword,
} from './_auth.ts';
import {
  buildMediaAccessUrl,
  deletePhotoObject,
  getStorageStatus,
  isValidStorageKey,
  readPhotoResponse,
  uploadPhotoObject,
} from './_r2.ts';
import type {
  D1Database,
  LocalObjectStore,
  PagesEnv,
  RawCategoryRow,
  RawPendingSubmissionRow,
  RawResolutionRow,
  RawUploadRow,
} from './_types.ts';

const PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const PHOTO_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const MAX_PHOTO_BYTES = 25 * 1024 * 1024;

function json(data: unknown, status = 200, noStore = false): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
  };
  if (noStore) {
    headers['Cache-Control'] = 'no-store';
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function getFileExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx).toLowerCase() : '';
}

function isUploadedFile(entry: unknown): entry is File {
  return (
    typeof entry === 'object' &&
    entry !== null &&
    'arrayBuffer' in entry &&
    typeof (entry as File).arrayBuffer === 'function' &&
    typeof (entry as File).name === 'string' &&
    typeof (entry as File).size === 'number'
  );
}

function isValidPhoto(file: File): boolean {
  const ext = getFileExtension(file.name);
  return PHOTO_MIMES.has(file.type) && PHOTO_EXTS.has(ext);
}

function parseExternalImageUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function slugifyCategory(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `category-${Date.now()}`;
}

function parseCategoryIds(input: unknown): number[] {
  if (Array.isArray(input)) {
    return input.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
        }
      } catch {
        return [];
      }
    }
    return trimmed
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
  }
  return [];
}

function parseBool(input: unknown): boolean {
  if (typeof input === 'boolean') return input;
  if (typeof input === 'number') return input === 1;
  if (typeof input === 'string') {
    const v = input.trim().toLowerCase();
    return v === 'true' || v === '1' || v === 'yes';
  }
  return false;
}

function getSafeDateString(input: unknown): string {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  return new Date().toISOString().slice(0, 10);
}

function mapCategory(row: RawCategoryRow): Category {
  return {
    id: Number(row.id),
    name: row.name,
    slug: row.slug,
    sortOrder: Number(row.sort_order),
    uploadCount:
      row.upload_count !== undefined && row.upload_count !== null
        ? Number(row.upload_count)
        : undefined,
    publishedCount:
      row.published_count !== undefined && row.published_count !== null
        ? Number(row.published_count)
        : undefined,
    createdAt: row.created_at,
  };
}

async function fetchCategoriesForUploads(
  db: D1Database,
  uploadIds: number[]
): Promise<Map<number, Category[]>> {
  const map = new Map<number, Category[]>();
  if (uploadIds.length === 0) return map;

  const placeholders = uploadIds.map(() => '?').join(',');
  const result = await db
    .prepare(
      `SELECT uc.upload_id, c.id, c.name, c.slug, c.sort_order, c.created_at
       FROM upload_categories uc
       JOIN categories c ON c.id = uc.category_id
       WHERE uc.upload_id IN (${placeholders})
       ORDER BY c.sort_order ASC, c.name ASC`
    )
    .bind(...uploadIds)
    .all<RawCategoryRow & { upload_id: number }>();

  for (const r of result.results) {
    const uid = Number(r.upload_id);
    const list = map.get(uid) || [];
    list.push(mapCategory(r));
    map.set(uid, list);
  }
  return map;
}

let siteContentEnsured = false;

async function ensureSiteContentTable(db: D1Database): Promise<void> {
  if (siteContentEnsured) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS site_content (
        content_key TEXT PRIMARY KEY,
        content_value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    )
    .run();
  siteContentEnsured = true;
}

async function readSiteContent(db: D1Database): Promise<SiteContent> {
  await ensureSiteContentTable(db);
  const res = await db
    .prepare('SELECT content_key, content_value FROM site_content')
    .all<{ content_key: string; content_value: string }>();
  const merged: SiteContent = { ...DEFAULT_SITE_CONTENT };
  for (const row of res.results) {
    if (row.content_key in merged && typeof row.content_value === 'string') {
      merged[row.content_key as keyof SiteContent] = row.content_value;
    }
  }
  return merged;
}

let homepageSlotsEnsured = false;

async function ensureHomepageSlotsTable(db: D1Database): Promise<void> {
  if (homepageSlotsEnsured) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS homepage_slots (
        slot TEXT PRIMARY KEY CHECK (slot IN ('hero', 'about')),
        upload_id INTEGER NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (upload_id) REFERENCES uploads(id) ON DELETE CASCADE
      )`
    )
    .run();
  homepageSlotsEnsured = true;
}

async function fetchHomepageSlotsForUploads(
  db: D1Database,
  uploadIds: number[]
): Promise<Map<number, 'hero' | 'about'>> {
  const map = new Map<number, 'hero' | 'about'>();
  if (uploadIds.length === 0) return map;

  await ensureHomepageSlotsTable(db);
  const placeholders = uploadIds.map(() => '?').join(',');
  const result = await db
    .prepare(`SELECT slot, upload_id FROM homepage_slots WHERE upload_id IN (${placeholders})`)
    .bind(...uploadIds)
    .all<{ slot: 'hero' | 'about'; upload_id: number }>();

  for (const r of result.results) {
    map.set(Number(r.upload_id), r.slot);
  }
  return map;
}

async function assignHomepageSlot(
  db: D1Database,
  uploadId: number,
  slot: 'hero' | 'about' | 'none'
): Promise<void> {
  await ensureHomepageSlotsTable(db);
  await db.prepare('DELETE FROM homepage_slots WHERE upload_id = ?').bind(uploadId).run();
  if (slot === 'hero' || slot === 'about') {
    await db
      .prepare(
        `INSERT INTO homepage_slots (slot, upload_id, updated_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT(slot) DO UPDATE SET upload_id = excluded.upload_id, updated_at = excluded.updated_at`
      )
      .bind(slot, uploadId)
      .run();
  }
}

let publicSubmissionsEnsured = false;

async function ensurePublicSubmissionsTable(db: D1Database): Promise<void> {
  if (publicSubmissionsEnsured) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS public_submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        caption TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        publisher_name TEXT NOT NULL,
        sdo_region TEXT NOT NULL,
        media_key TEXT NOT NULL,
        media_mime TEXT NOT NULL,
        media_size INTEGER NOT NULL DEFAULT 0,
        original_filename TEXT NOT NULL,
        category_ids TEXT NOT NULL DEFAULT '[]',
        upload_date TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`
    )
    .run();
  publicSubmissionsEnsured = true;
}

const publicSubmitAttempts = new Map<string, number[]>();
const PUBLIC_SUBMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_PUBLIC_SUBMITS = 15;

function checkPublicSubmissionRateLimit(ip: string): boolean {
  const now = Date.now();
  const recent = (publicSubmitAttempts.get(ip) || []).filter(
    (ts) => now - ts < PUBLIC_SUBMIT_WINDOW_MS
  );
  if (recent.length >= MAX_PUBLIC_SUBMITS) {
    publicSubmitAttempts.set(ip, recent);
    return false;
  }
  recent.push(now);
  publicSubmitAttempts.set(ip, recent);
  return true;
}

async function mapPendingSubmissions(
  env: PagesEnv,
  rows: RawPendingSubmissionRow[]
): Promise<PendingSubmission[]> {
  if (rows.length === 0) return [];
  const allCatsRes = await env.DB.prepare(
    'SELECT * FROM categories ORDER BY sort_order ASC, name ASC'
  ).all<RawCategoryRow>();
  const catById = new Map<number, Category>();
  for (const row of allCatsRes.results) {
    const mapped = mapCategory(row);
    catById.set(mapped.id, mapped);
  }

  return rows.map((row) => {
    const parsedIds = parseCategoryIds(row.category_ids);
    const categories = parsedIds
      .map((cid) => catById.get(cid))
      .filter((c): c is Category => Boolean(c));
    return {
      id: Number(row.id),
      caption: row.caption,
      description: row.description,
      publisherName: row.publisher_name,
      sdoRegion: row.sdo_region,
      mediaKey: row.media_key,
      mediaUrl: buildMediaAccessUrl(env, row.media_key),
      mediaMime: row.media_mime,
      mediaSize: Number(row.media_size),
      originalFilename: row.original_filename,
      categoryIds: parsedIds,
      categories,
      uploadDate: row.upload_date,
      createdAt: row.created_at,
    };
  });
}

async function mapUploads(env: PagesEnv, rows: RawUploadRow[]): Promise<UploadItem[]> {
  const ids = rows.map((r) => Number(r.id));
  const [catMap, slotMap] = await Promise.all([
    fetchCategoriesForUploads(env.DB, ids),
    fetchHomepageSlotsForUploads(env.DB, ids),
  ]);
  return rows.map((r) => {
    const id = Number(r.id);
    const ytId = extractYouTubeIdFromMediaKey(r.media_key);
    return {
      id,
      caption: r.caption,
      description: r.description,
      contributorName: r.contributor_name,
      affiliation: r.affiliation,
      mediaType: r.media_type,
      mediaKey: r.media_key,
      mediaUrl: ytId
        ? `https://www.youtube.com/embed/${ytId}?rel=0`
        : buildMediaAccessUrl(env, r.media_key),
      mediaMime: r.media_mime,
      mediaSize: Number(r.media_size),
      originalFilename: r.original_filename,
      youtubeId: ytId || undefined,
      youtubeWatchUrl: ytId ? `https://www.youtube.com/watch?v=${ytId}` : undefined,
      youtubeThumbnailUrl: ytId
        ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`
        : undefined,
      supportingDocKey: r.supporting_doc_key,
      supportingDocUrl: r.supporting_doc_key
        ? buildMediaAccessUrl(env, r.supporting_doc_key, true)
        : '',
      supportingDocName: r.supporting_doc_name,
      supportingDocMime: r.supporting_doc_mime,
      isTopUpload: Number(r.is_top_upload) === 1,
      homepageSlot: slotMap.get(id) ?? null,
      status: r.status,
      uploadDate: r.upload_date,
      categories: catMap.get(id) || [],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });
}

function mapResolution(env: PagesEnv, row: RawResolutionRow): ResolutionItem {
  const isExternalGdrive =
    row.document_key.startsWith('https://') || row.document_key.startsWith('http://');
  const resolvedUrl = isExternalGdrive
    ? row.document_key
    : buildMediaAccessUrl(env, row.document_key, false);

  return {
    id: Number(row.id),
    type: row.type,
    resolutionNumber: row.resolution_number,
    title: row.title,
    description: row.description,
    resolutionDate: row.resolution_date,
    documentKey: row.document_key,
    documentUrl: resolvedUrl,
    documentDownloadUrl: resolvedUrl,
    documentName: row.document_name,
    documentMime: row.document_mime,
    documentSize: Number(row.document_size),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await request.json();
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function handleApiRequest(
  request: Request,
  env: PagesEnv,
  localStore?: LocalObjectStore
): Promise<Response> {
  if (!env.DB) {
    return json(
      { error: 'Cloudflare D1 binding (DB) is not configured.' },
      500
    );
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();
  const db = env.DB;

  try {
    // =========================================================================
    // HEALTH & STORAGE PROXY
    // =========================================================================
    if (method === 'GET' && path === '/api/health') {
      const storage = getStorageStatus(env);
      return json({
        ok: true,
        storageMode: storage.mode,
        databaseMode: 'd1',
      });
    }

    if ((method === 'GET' || method === 'HEAD') && path.startsWith('/api/media/')) {
      const rawKey = path.slice('/api/media/'.length);
      let decodedKey = rawKey;
      try {
        decodedKey = rawKey
          .split('/')
          .map((seg) => decodeURIComponent(seg))
          .join('/');
      } catch {
        decodedKey = rawKey;
      }

      if (!isValidStorageKey(decodedKey)) {
        return json({ error: 'Invalid media path' }, 400);
      }

      const download = url.searchParams.get('download') === '1';
      const fileRes = await readPhotoResponse(
        env,
        localStore,
        decodedKey,
        request.headers.get('range'),
        download,
        'public, max-age=31536000'
      );
      if (!fileRes) {
        return json({ error: 'Media file not found' }, 404);
      }
      if (method === 'HEAD') {
        return new Response(null, { status: fileRes.status, headers: fileRes.headers });
      }
      return fileRes;
    }

    if (method === 'GET' && path === '/api/storage/file') {
      const key = url.searchParams.get('key') || '';
      const download = url.searchParams.get('download') === '1';

      if (!isValidStorageKey(key)) {
        return json({ error: 'Invalid file key' }, 400);
      }

      const fileRes = await readPhotoResponse(
        env,
        localStore,
        key,
        request.headers.get('range'),
        download
      );
      if (!fileRes) {
        return json({ error: 'File not found' }, 404);
      }
      return fileRes;
    }

    // =========================================================================
    // PUBLIC CATEGORIES, STATS, GALLERY, TOP UPLOADS & RESOLUTIONS
    // =========================================================================
    if (method === 'GET' && path === '/api/categories') {
      const result = await db
        .prepare(
          `SELECT c.id, c.name, c.slug, c.sort_order, c.created_at,
                  COUNT(uc.upload_id) AS upload_count,
                  SUM(CASE WHEN u.status = 'published' THEN 1 ELSE 0 END) AS published_count
           FROM categories c
           LEFT JOIN upload_categories uc ON uc.category_id = c.id
           LEFT JOIN uploads u ON u.id = uc.upload_id
           GROUP BY c.id
           ORDER BY c.sort_order ASC, c.name ASC`
        )
        .all<RawCategoryRow>();

      return json({ categories: result.results.map(mapCategory) });
    }

    if (method === 'GET' && path === '/api/stats/public') {
      const [pubRow, topRow, catRow, adoptedRow, delibRow] = await Promise.all([
        db
          .prepare("SELECT COUNT(*) AS cnt FROM uploads WHERE status = 'published'")
          .first<{ cnt: number }>(),
        db
          .prepare(
            "SELECT COUNT(*) AS cnt FROM uploads WHERE status = 'published' AND is_top_upload = 1"
          )
          .first<{ cnt: number }>(),
        db.prepare('SELECT COUNT(*) AS cnt FROM categories').first<{ cnt: number }>(),
        db
          .prepare("SELECT COUNT(*) AS cnt FROM resolutions WHERE type = 'adopted'")
          .first<{ cnt: number }>(),
        db
          .prepare("SELECT COUNT(*) AS cnt FROM resolutions WHERE type = 'deliberation'")
          .first<{ cnt: number }>(),
      ]);

      const payload: PublicStats = {
        publishedUploads: Number(pubRow?.cnt ?? 0),
        topUploads: Number(topRow?.cnt ?? 0),
        categories: Number(catRow?.cnt ?? 0),
        adoptedResolutions: Number(adoptedRow?.cnt ?? 0),
        deliberationResolutions: Number(delibRow?.cnt ?? 0),
      };
      return json(payload);
    }

    if (method === 'GET' && path === '/api/uploads/top') {
      const result = await db
        .prepare(
          `SELECT * FROM uploads
           WHERE status = 'published' AND is_top_upload = 1
           ORDER BY upload_date DESC, created_at DESC`
        )
        .all<RawUploadRow>();
      return json({ uploads: await mapUploads(env, result.results) });
    }

    if (method === 'GET' && path === '/api/uploads/homepage') {
      await ensureHomepageSlotsTable(db);
      const [explicitRes, topPhotosRes] = await Promise.all([
        db
          .prepare(
            `SELECT hs.slot, u.*
             FROM homepage_slots hs
             JOIN uploads u ON u.id = hs.upload_id
             WHERE u.status = 'published' AND u.media_type = 'photo'`
          )
          .all<RawUploadRow & { slot: 'hero' | 'about' }>(),
        db
          .prepare(
            `SELECT * FROM uploads
             WHERE status = 'published' AND is_top_upload = 1 AND media_type = 'photo'
             ORDER BY upload_date DESC, created_at DESC
             LIMIT 8`
          )
          .all<RawUploadRow>(),
      ]);

      let heroRow: RawUploadRow | null = null;
      let aboutRow: RawUploadRow | null = null;

      for (const row of explicitRes.results) {
        if (row.slot === 'hero') heroRow = row;
        if (row.slot === 'about') aboutRow = row;
      }

      if (!heroRow) {
        heroRow =
          topPhotosRes.results.find((r) => Number(r.id) !== Number(aboutRow?.id ?? -1)) || null;
      }
      if (!aboutRow) {
        aboutRow =
          topPhotosRes.results.find((r) => Number(r.id) !== Number(heroRow?.id ?? -1)) || null;
      }

      const toMap: RawUploadRow[] = [];
      if (heroRow) toMap.push(heroRow);
      if (aboutRow && Number(aboutRow.id) !== Number(heroRow?.id ?? -1)) toMap.push(aboutRow);
      const mapped = toMap.length > 0 ? await mapUploads(env, toMap) : [];

      return json({
        hero: heroRow ? mapped.find((m) => m.id === Number(heroRow!.id)) ?? null : null,
        about: aboutRow ? mapped.find((m) => m.id === Number(aboutRow!.id)) ?? null : null,
      });
    }

    if (method === 'GET' && path === '/api/uploads') {
      const search = (url.searchParams.get('q') || '').trim();
      const categorySlug = (url.searchParams.get('category') || '').trim();
      const mediaType = (url.searchParams.get('mediaType') || '').trim();
      const sort = url.searchParams.get('sort') === 'asc' ? 'ASC' : 'DESC';
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 12, 1), 60);
      const offset = Math.max(Number(url.searchParams.get('offset')) || 0, 0);

      const conditions: string[] = ["u.status = 'published'"];
      const params: unknown[] = [];

      if (search) {
        conditions.push(
          '(u.caption LIKE ? OR u.description LIKE ? OR u.contributor_name LIKE ? OR u.affiliation LIKE ?)'
        );
        const pattern = `%${search}%`;
        params.push(pattern, pattern, pattern, pattern);
      }

      if (mediaType === 'photo' || mediaType === 'video') {
        conditions.push('u.media_type = ?');
        params.push(mediaType);
      }

      let joinSql = '';
      if (categorySlug && categorySlug !== 'all') {
        joinSql =
          'JOIN upload_categories uc ON uc.upload_id = u.id JOIN categories c ON c.id = uc.category_id';
        conditions.push('c.slug = ?');
        params.push(categorySlug);
      }

      const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

      const countRow = await db
        .prepare(`SELECT COUNT(DISTINCT u.id) AS total FROM uploads u ${joinSql} ${whereSql}`)
        .bind(...params)
        .first<{ total: number }>();
      const total = Number(countRow?.total ?? 0);

      const rows = await db
        .prepare(
          `SELECT DISTINCT u.* FROM uploads u ${joinSql} ${whereSql}
           ORDER BY u.upload_date ${sort}, u.created_at ${sort}
           LIMIT ? OFFSET ?`
        )
        .bind(...params, limit, offset)
        .all<RawUploadRow>();

      return json({
        uploads: await mapUploads(env, rows.results),
        total,
        hasMore: offset + rows.results.length < total,
      });
    }

    if (method === 'GET' && path === '/api/resolutions') {
      const type = (url.searchParams.get('type') || '').trim();
      const search = (url.searchParams.get('q') || '').trim();

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (type === 'adopted' || type === 'deliberation') {
        conditions.push('type = ?');
        params.push(type);
      }

      if (search) {
        conditions.push('(title LIKE ? OR resolution_number LIKE ? OR description LIKE ?)');
        const pattern = `%${search}%`;
        params.push(pattern, pattern, pattern);
      }

      const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await db
        .prepare(
          `SELECT * FROM resolutions ${whereSql}
           ORDER BY resolution_date DESC, created_at DESC`
        )
        .bind(...params)
        .all<RawResolutionRow>();

      return json({ resolutions: rows.results.map((r) => mapResolution(env, r)) });
    }

    if (method === 'GET' && path === '/api/site-content') {
      const content = await readSiteContent(db);
      return json({ content });
    }

    // =========================================================================
    // PUBLIC CONTRIBUTOR PHOTO SUBMISSION (MODERATION QUEUE)
    // =========================================================================
    if (method === 'POST' && path === '/api/submissions') {
      const clientIp =
        request.headers.get('cf-connecting-ip') ||
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        'unknown';

      if (!checkPublicSubmissionRateLimit(clientIp)) {
        return json(
          { error: 'Too many submissions from your network. Please wait a few minutes and try again.' },
          429,
          true
        );
      }

      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        return json({ error: 'Invalid form submission.' }, 400, true);
      }

      const mediaEntry = formData.get('media');
      const mediaFile = isUploadedFile(mediaEntry) && mediaEntry.size > 0 ? mediaEntry : null;
      const imageUrlEntry = formData.get('imageUrl') ?? formData.get('embedImageUrl');
      const imageUrlRaw = typeof imageUrlEntry === 'string' ? imageUrlEntry.trim() : '';

      if (!mediaFile && !imageUrlRaw) {
        return json(
          { error: 'Please upload a photograph or paste an image link.' },
          400,
          true
        );
      }

      if (mediaFile && imageUrlRaw) {
        return json(
          { error: 'Please submit either a photograph file or an image URL, not both.' },
          400,
          true
        );
      }

      let parsedImageUrl: string | null = null;
      if (imageUrlRaw) {
        parsedImageUrl = parseExternalImageUrl(imageUrlRaw);
        if (!parsedImageUrl) {
          return json(
            { error: 'Invalid image URL. Please enter a valid https:// or http:// image link.' },
            400,
            true
          );
        }
      } else if (mediaFile) {
        if (mediaFile.size > MAX_PHOTO_BYTES) {
          return json({ error: 'Uploaded photograph exceeds the 25MB size limit.' }, 413, true);
        }
        if (!isValidPhoto(mediaFile)) {
          return json(
            { error: 'Only photograph files (JPG, PNG, WebP, GIF) are accepted.' },
            400,
            true
          );
        }
      }

      const caption = String(formData.get('caption') ?? '').trim().slice(0, 240);
      const description = String(formData.get('description') ?? '').trim().slice(0, 2000);
      const publisherName = String(
        formData.get('publisherName') ?? formData.get('contributorName') ?? ''
      )
        .trim()
        .slice(0, 120);
      const sdoRegion = String(
        formData.get('sdoRegion') ?? formData.get('affiliation') ?? ''
      )
        .trim()
        .slice(0, 160);
      const requestedCategoryIds = parseCategoryIds(formData.get('categoryIds'));
      const uploadDate = getSafeDateString(formData.get('uploadDate'));

      if (!caption || !publisherName || !sdoRegion) {
        return json(
          { error: 'Caption, Name of Publisher, and SDO / Region are required.' },
          400,
          true
        );
      }

      if (requestedCategoryIds.length === 0) {
        return json({ error: 'Please select at least one category.' }, 400, true);
      }

      await ensurePublicSubmissionsTable(db);

      const catRows = await db.prepare('SELECT id FROM categories').all<{ id: number }>();
      const validCatIdSet = new Set(catRows.results.map((r) => Number(r.id)));
      const categoryIds = requestedCategoryIds.filter((cid) => validCatIdSet.has(cid));
      if (categoryIds.length === 0) {
        return json({ error: 'Please select a valid category.' }, 400, true);
      }

      let mediaStoredKey = '';
      let mediaMime = '';
      let mediaSize = 0;
      let originalFilename = '';

      try {
        if (parsedImageUrl) {
          mediaStoredKey = `embed:${parsedImageUrl}`;
          mediaMime = 'image/url';
          mediaSize = 0;
          originalFilename = parsedImageUrl;
        } else if (mediaFile) {
          const buffer = await mediaFile.arrayBuffer();
          const storedMedia = await uploadPhotoObject(env, localStore, {
            buffer,
            originalFilename: mediaFile.name,
            mimeType: mediaFile.type,
          });
          mediaStoredKey = storedMedia.key;
          mediaMime = mediaFile.type;
          mediaSize = mediaFile.size;
          originalFilename = mediaFile.name;
        }

        const insertRes = await db
          .prepare(
            `INSERT INTO public_submissions (
              caption, description, publisher_name, sdo_region,
              media_key, media_mime, media_size, original_filename,
              category_ids, upload_date, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
          )
          .bind(
            caption,
            description,
            publisherName,
            sdoRegion,
            mediaStoredKey,
            mediaMime,
            mediaSize,
            originalFilename,
            JSON.stringify(categoryIds),
            uploadDate
          )
          .run();

        const insertedId = Number(insertRes.meta?.last_row_id || 0);
        const created = await db
          .prepare('SELECT * FROM public_submissions WHERE id = ?')
          .bind(insertedId)
          .first<RawPendingSubmissionRow>();
        if (!created) {
          throw new Error('Failed to save submission record.');
        }

        const mapped = await mapPendingSubmissions(env, [created]);
        return json({ submission: mapped[0] }, 201, true);
      } catch (err) {
        if (
          mediaStoredKey &&
          !mediaStoredKey.startsWith('embed:') &&
          !mediaStoredKey.startsWith('youtube:')
        ) {
          await deletePhotoObject(env, localStore, mediaStoredKey);
        }
        return json(
          { error: err instanceof Error ? err.message : 'Failed to submit photograph.' },
          500,
          true
        );
      }
    }

    // =========================================================================
    // AUTHENTICATION ROUTES
    // =========================================================================
    if (method === 'POST' && path === '/api/auth/login') {
      const clientIp =
        request.headers.get('cf-connecting-ip') ||
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        'unknown';

      if (!checkLoginRateLimit(clientIp)) {
        return json(
          { error: 'Too many login attempts. Please wait a few minutes and try again.' },
          429,
          true
        );
      }

      const body = await readJsonBody(request);
      const password = typeof body.password === 'string' ? body.password : '';
      if (!password) {
        return json({ error: 'Administrator password is required.' }, 400, true);
      }

      const result = await verifyAdminPassword(env, password);
      if (!result.valid) {
        return json({ error: 'Invalid administrator password.' }, 401, true);
      }

      clearLoginRateLimit(clientIp);
      const token = await issueSessionToken(env, result.tokenVersion);
      return json(
        {
          token,
          isInitialPassword: result.isInitialPassword,
        },
        200,
        true
      );
    }

    if (
      path === '/api/auth/session' ||
      path === '/api/auth/logout' ||
      path === '/api/auth/change-password' ||
      path.startsWith('/api/admin')
    ) {
      const authCheck = await authenticateRequest(request, env);
      if (!authCheck.ok) {
        return json({ error: authCheck.error }, authCheck.status, true);
      }
    }

    if (method === 'GET' && path === '/api/auth/session') {
      const auth = await getAuthRecord(db);
      const envOverride = Boolean(getAdminPasswordEnv(env));
      return json(
        {
          authenticated: true,
          isInitialPassword: !envOverride && Number(auth.is_initial_password) === 1,
        },
        200,
        true
      );
    }

    if (method === 'POST' && path === '/api/auth/logout') {
      await db
        .prepare(
          "UPDATE admin_auth SET token_version = token_version + 1, updated_at = datetime('now') WHERE id = 1"
        )
        .run();
      return json({ ok: true }, 200, true);
    }

    if (method === 'POST' && path === '/api/auth/change-password') {
      if (getAdminPasswordEnv(env)) {
        return json(
          {
            error:
              'Password is currently managed via the ADMIN_PASSWORD environment variable. Update it in your Cloudflare Pages Environment Variables settings.',
          },
          400,
          true
        );
      }

      const body = await readJsonBody(request);
      const currentPassword =
        typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

      if (!currentPassword || !newPassword) {
        return json({ error: 'Current and new passwords are required.' }, 400, true);
      }

      if (newPassword.length < 10) {
        return json(
          { error: 'New password must be at least 10 characters long.' },
          400,
          true
        );
      }

      const check = await verifyAdminPassword(env, currentPassword);
      if (!check.valid) {
        return json({ error: 'Current password is incorrect.' }, 401, true);
      }

      const newHash = await hashPassword(newPassword);
      await db
        .prepare(
          `UPDATE admin_auth
           SET password_hash = ?, token_version = token_version + 1, is_initial_password = 0, updated_at = datetime('now')
           WHERE id = 1`
        )
        .bind(newHash)
        .run();

      const updated = await getAuthRecord(db);
      const token = await issueSessionToken(env, Number(updated.token_version));
      return json({ ok: true, token, isInitialPassword: false }, 200, true);
    }

    // =========================================================================
    // PROTECTED SECRETARIAT ADMIN ROUTES
    // =========================================================================
    if (method === 'GET' && path === '/api/admin/overview') {
      await ensurePublicSubmissionsTable(db);
      const [
        totalRow,
        pubRow,
        draftRow,
        pendingRow,
        topRow,
        catRow,
        adoptedRow,
        delibRow,
        auth,
      ] = await Promise.all([
        db.prepare('SELECT COUNT(*) AS cnt FROM uploads').first<{ cnt: number }>(),
        db
          .prepare("SELECT COUNT(*) AS cnt FROM uploads WHERE status = 'published'")
          .first<{ cnt: number }>(),
        db
          .prepare("SELECT COUNT(*) AS cnt FROM uploads WHERE status = 'draft'")
          .first<{ cnt: number }>(),
        db.prepare('SELECT COUNT(*) AS cnt FROM public_submissions').first<{ cnt: number }>(),
        db
          .prepare('SELECT COUNT(*) AS cnt FROM uploads WHERE is_top_upload = 1')
          .first<{ cnt: number }>(),
        db.prepare('SELECT COUNT(*) AS cnt FROM categories').first<{ cnt: number }>(),
        db
          .prepare("SELECT COUNT(*) AS cnt FROM resolutions WHERE type = 'adopted'")
          .first<{ cnt: number }>(),
        db
          .prepare("SELECT COUNT(*) AS cnt FROM resolutions WHERE type = 'deliberation'")
          .first<{ cnt: number }>(),
        getAuthRecord(db),
      ]);

      const storage = getStorageStatus(env);
      const envOverride = Boolean(getAdminPasswordEnv(env));

      const overview: AdminOverview = {
        totalUploads: Number(totalRow?.cnt ?? 0),
        publishedUploads: Number(pubRow?.cnt ?? 0),
        draftUploads: Number(draftRow?.cnt ?? 0),
        pendingSubmissions: Number(pendingRow?.cnt ?? 0),
        topUploads: Number(topRow?.cnt ?? 0),
        categories: Number(catRow?.cnt ?? 0),
        adoptedResolutions: Number(adoptedRow?.cnt ?? 0),
        deliberationResolutions: Number(delibRow?.cnt ?? 0),
        storageMode: storage.mode,
        r2BucketName: storage.r2BucketName,
        isInitialPassword: !envOverride && Number(auth.is_initial_password) === 1,
      };
      return json(overview, 200, true);
    }

    // =========================================================================
    // PROTECTED PUBLIC SUBMISSION MODERATION QUEUE
    // =========================================================================
    if (method === 'GET' && path === '/api/admin/submissions') {
      await ensurePublicSubmissionsTable(db);
      const rows = await db
        .prepare('SELECT * FROM public_submissions ORDER BY created_at DESC, id DESC')
        .all<RawPendingSubmissionRow>();
      return json({ submissions: await mapPendingSubmissions(env, rows.results) }, 200, true);
    }

    const approveSubmissionMatch = /^\/api\/admin\/submissions\/(\d+)\/approve$/.exec(path);
    if (method === 'POST' && approveSubmissionMatch) {
      const id = Number(approveSubmissionMatch[1]);
      if (!Number.isInteger(id) || id <= 0) {
        return json({ error: 'Invalid submission ID.' }, 400, true);
      }

      await ensurePublicSubmissionsTable(db);
      const pending = await db
        .prepare('SELECT * FROM public_submissions WHERE id = ?')
        .bind(id)
        .first<RawPendingSubmissionRow>();
      if (!pending) {
        return json({ error: 'Pending submission not found.' }, 404, true);
      }

      const body = await readJsonBody(request);
      const caption =
        typeof body.caption === 'string' && body.caption.trim()
          ? body.caption.trim().slice(0, 240)
          : pending.caption;
      const description =
        typeof body.description === 'string'
          ? body.description.trim().slice(0, 2000)
          : pending.description;
      const publisherName =
        typeof body.publisherName === 'string' && body.publisherName.trim()
          ? body.publisherName.trim().slice(0, 120)
          : pending.publisher_name;
      const sdoRegion =
        typeof body.sdoRegion === 'string' && body.sdoRegion.trim()
          ? body.sdoRegion.trim().slice(0, 160)
          : pending.sdo_region;
      const uploadDate =
        body.uploadDate !== undefined ? getSafeDateString(body.uploadDate) : pending.upload_date;
      const isTopUpload = body.isTopUpload !== undefined ? (parseBool(body.isTopUpload) ? 1 : 0) : 0;
      const homepageSlot =
        body.homepageSlot === 'hero' || body.homepageSlot === 'about' ? body.homepageSlot : null;

      const requestedCategoryIds =
        body.categoryIds !== undefined
          ? parseCategoryIds(body.categoryIds)
          : parseCategoryIds(pending.category_ids);

      const catRows = await db.prepare('SELECT id FROM categories').all<{ id: number }>();
      const validCatIdSet = new Set(catRows.results.map((r) => Number(r.id)));
      const categoryIds = requestedCategoryIds.filter((cid) => validCatIdSet.has(cid));

      if (!caption || !publisherName || !sdoRegion) {
        return json(
          { error: 'Caption, Name of Publisher, and SDO / Region are required.' },
          400,
          true
        );
      }
      if (categoryIds.length === 0) {
        return json({ error: 'Please select at least one valid category before approving.' }, 400, true);
      }

      const insertRes = await db
        .prepare(
          `INSERT INTO uploads (
            caption, description, contributor_name, affiliation,
            media_type, media_key, media_mime, media_size, original_filename,
            supporting_doc_key, supporting_doc_name, supporting_doc_mime,
            is_top_upload, status, upload_date, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'photo', ?, ?, ?, ?, '', '', '', ?, 'published', ?, datetime('now'), datetime('now'))`
        )
        .bind(
          caption,
          description,
          publisherName,
          sdoRegion,
          pending.media_key,
          pending.media_mime,
          Number(pending.media_size),
          pending.original_filename,
          isTopUpload,
          uploadDate
        )
        .run();

      const insertedId = Number(insertRes.meta?.last_row_id || 0);
      if (insertedId <= 0) {
        throw new Error('Failed to create published upload from submission.');
      }

      const stmts = [
        ...categoryIds.map((catId) =>
          db
            .prepare('INSERT OR IGNORE INTO upload_categories (upload_id, category_id) VALUES (?, ?)')
            .bind(insertedId, catId)
        ),
        db.prepare('DELETE FROM public_submissions WHERE id = ?').bind(id),
      ];
      await db.batch(stmts);

      if (homepageSlot) {
        await assignHomepageSlot(db, insertedId, homepageSlot);
      }

      const created = await db
        .prepare('SELECT * FROM uploads WHERE id = ?')
        .bind(insertedId)
        .first<RawUploadRow>();
      if (!created) {
        throw new Error('Failed to load approved upload.');
      }

      const mapped = await mapUploads(env, [created]);
      return json({ upload: mapped[0] }, 200, true);
    }

    const rejectSubmissionMatch =
      /^\/api\/admin\/submissions\/(\d+)(?:\/reject)?$/.exec(path);
    if (
      rejectSubmissionMatch &&
      (method === 'DELETE' ||
        (method === 'POST' && path.endsWith('/reject')))
    ) {
      const id = Number(rejectSubmissionMatch[1]);
      if (!Number.isInteger(id) || id <= 0) {
        return json({ error: 'Invalid submission ID.' }, 400, true);
      }

      await ensurePublicSubmissionsTable(db);
      const pending = await db
        .prepare('SELECT * FROM public_submissions WHERE id = ?')
        .bind(id)
        .first<RawPendingSubmissionRow>();
      if (!pending) {
        return json({ error: 'Pending submission not found.' }, 404, true);
      }

      await db.prepare('DELETE FROM public_submissions WHERE id = ?').bind(id).run();
      await deletePhotoObject(env, localStore, pending.media_key);
      return json({ ok: true }, 200, true);
    }

    if (method === 'GET' && path === '/api/admin/uploads') {
      const search = (url.searchParams.get('q') || '').trim();
      const status = (url.searchParams.get('status') || '').trim();
      const categoryId = Number(url.searchParams.get('categoryId')) || 0;
      const topOnly = url.searchParams.get('topOnly') === 'true';

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (search) {
        conditions.push(
          '(u.caption LIKE ? OR u.description LIKE ? OR u.contributor_name LIKE ? OR u.affiliation LIKE ?)'
        );
        const pattern = `%${search}%`;
        params.push(pattern, pattern, pattern, pattern);
      }

      if (status === 'published' || status === 'draft') {
        conditions.push('u.status = ?');
        params.push(status);
      }

      if (topOnly) {
        conditions.push('u.is_top_upload = 1');
      }

      let joinSql = '';
      if (categoryId > 0) {
        joinSql = 'JOIN upload_categories uc ON uc.upload_id = u.id';
        conditions.push('uc.category_id = ?');
        params.push(categoryId);
      }

      const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await db
        .prepare(
          `SELECT DISTINCT u.* FROM uploads u ${joinSql} ${whereSql}
           ORDER BY u.upload_date DESC, u.created_at DESC`
        )
        .bind(...params)
        .all<RawUploadRow>();

      return json({ uploads: await mapUploads(env, rows.results) }, 200, true);
    }

    if (method === 'POST' && path === '/api/admin/uploads') {
      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        return json({ error: 'Invalid multipart form data.' }, 400, true);
      }

      const mediaEntry = formData.get('media');
      const mediaFile = isUploadedFile(mediaEntry) && mediaEntry.size > 0 ? mediaEntry : null;
      const imageUrlEntry = formData.get('imageUrl') ?? formData.get('embedImageUrl');
      const imageUrlRaw = typeof imageUrlEntry === 'string' ? imageUrlEntry.trim() : '';
      const youtubeEntry = formData.get('youtubeUrl');
      const youtubeUrlRaw = typeof youtubeEntry === 'string' ? youtubeEntry.trim() : '';

      const providedSources = [
        Boolean(mediaFile),
        Boolean(imageUrlRaw),
        Boolean(youtubeUrlRaw),
      ].filter(Boolean).length;

      if (providedSources === 0) {
        return json(
          {
            error:
              'Please upload a photograph, embed an image URL, or provide a YouTube video URL.',
          },
          400,
          true
        );
      }

      if (providedSources > 1) {
        return json(
          {
            error:
              'Submit only one media source: a photograph file, an embedded image URL, or a YouTube link.',
          },
          400,
          true
        );
      }

      let mediaType: 'photo' | 'video' = 'photo';
      let parsedYt: ReturnType<typeof parseYouTubeUrl> = null;
      let parsedImageUrl: string | null = null;

      if (youtubeUrlRaw) {
        parsedYt = parseYouTubeUrl(youtubeUrlRaw);
        if (!parsedYt) {
          return json(
            {
              error:
                'Invalid YouTube URL. Please enter a valid youtube.com or youtu.be video link.',
            },
            400,
            true
          );
        }
        mediaType = 'video';
      } else if (imageUrlRaw) {
        parsedImageUrl = parseExternalImageUrl(imageUrlRaw);
        if (!parsedImageUrl) {
          return json(
            { error: 'Invalid image URL. Please provide an https:// or http:// image link.' },
            400,
            true
          );
        }
        mediaType = 'photo';
      } else if (mediaFile) {
        if (mediaFile.size > MAX_PHOTO_BYTES) {
          return json({ error: 'Uploaded file exceeds the 25MB size limit.' }, 413, true);
        }
        if (!isValidPhoto(mediaFile)) {
          return json(
            {
              error:
                'Only photograph files (JPG, PNG, WebP, GIF) can be uploaded to Cloudflare R2. For videos, link a YouTube URL.',
            },
            400,
            true
          );
        }
        mediaType = 'photo';
      }

      const caption = String(formData.get('caption') ?? '').trim();
      const description = String(formData.get('description') ?? '').trim();
      const contributorName = String(formData.get('contributorName') ?? '').trim();
      const affiliation = String(formData.get('affiliation') ?? '').trim();
      const categoryIds = parseCategoryIds(formData.get('categoryIds'));
      const isTopUpload = parseBool(formData.get('isTopUpload')) ? 1 : 0;
      const homepageSlotRaw = String(formData.get('homepageSlot') ?? '').trim();
      const homepageSlot =
        homepageSlotRaw === 'hero' || homepageSlotRaw === 'about' ? homepageSlotRaw : null;
      const status = formData.get('status') === 'draft' ? 'draft' : 'published';
      const uploadDate = getSafeDateString(formData.get('uploadDate'));

      if (!caption || !contributorName || !affiliation) {
        return json(
          { error: 'Caption, contributor name, and school/division/region are required.' },
          400,
          true
        );
      }

      if (categoryIds.length === 0) {
        return json({ error: 'Please select at least one category.' }, 400, true);
      }

      if (homepageSlot && mediaType !== 'photo') {
        return json(
          { error: 'Only photograph uploads can be featured in a homepage image slot.' },
          400,
          true
        );
      }

      let mediaStoredKey = '';
      let mediaMime = '';
      let mediaSize = 0;
      let originalFilename = '';
      let insertedId = 0;

      try {
        if (mediaType === 'video' && parsedYt) {
          mediaStoredKey = `youtube:${parsedYt.videoId}`;
          mediaMime = 'video/youtube';
          mediaSize = 0;
          originalFilename = parsedYt.watchUrl;
        } else if (parsedImageUrl) {
          mediaStoredKey = `embed:${parsedImageUrl}`;
          mediaMime = 'image/url';
          mediaSize = 0;
          originalFilename = parsedImageUrl;
        } else if (mediaFile) {
          const buffer = await mediaFile.arrayBuffer();
          const storedMedia = await uploadPhotoObject(env, localStore, {
            buffer,
            originalFilename: mediaFile.name,
            mimeType: mediaFile.type,
          });
          mediaStoredKey = storedMedia.key;
          mediaMime = mediaFile.type;
          mediaSize = mediaFile.size;
          originalFilename = mediaFile.name;
        }

        const insertRes = await db
          .prepare(
            `INSERT INTO uploads (
              caption, description, contributor_name, affiliation,
              media_type, media_key, media_mime, media_size, original_filename,
              supporting_doc_key, supporting_doc_name, supporting_doc_mime,
              is_top_upload, status, upload_date, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', '', ?, ?, ?, datetime('now'), datetime('now'))`
          )
          .bind(
            caption,
            description,
            contributorName,
            affiliation,
            mediaType,
            mediaStoredKey,
            mediaMime,
            mediaSize,
            originalFilename,
            isTopUpload,
            status,
            uploadDate
          )
          .run();

        insertedId = Number(insertRes.meta?.last_row_id || 0);

        if (categoryIds.length > 0 && insertedId > 0) {
          const catStmts = categoryIds.map((catId) =>
            db
              .prepare(
                'INSERT OR IGNORE INTO upload_categories (upload_id, category_id) VALUES (?, ?)'
              )
              .bind(insertedId, catId)
          );
          await db.batch(catStmts);
        }

        if (homepageSlot && status === 'published' && insertedId > 0) {
          await assignHomepageSlot(db, insertedId, homepageSlot);
        }

        const created = await db
          .prepare('SELECT * FROM uploads WHERE id = ?')
          .bind(insertedId)
          .first<RawUploadRow>();
        if (!created) {
          throw new Error('Failed to load newly created upload.');
        }

        const mapped = await mapUploads(env, [created]);
        return json({ upload: mapped[0] }, 201, true);
      } catch (err) {
        if (insertedId > 0) {
          await db
            .batch([
              db.prepare('DELETE FROM upload_categories WHERE upload_id = ?').bind(insertedId),
              db.prepare('DELETE FROM uploads WHERE id = ?').bind(insertedId),
            ])
            .catch(() => undefined);
        }
        if (
          mediaStoredKey &&
          !mediaStoredKey.startsWith('youtube:') &&
          !mediaStoredKey.startsWith('embed:')
        ) {
          await deletePhotoObject(env, localStore, mediaStoredKey);
        }
        return json(
          { error: err instanceof Error ? err.message : 'Failed to store uploaded media.' },
          500,
          true
        );
      }
    }

    const uploadFileMatch = /^\/api\/admin\/uploads\/(\d+)\/file$/.exec(path);
    if (method === 'PUT' && uploadFileMatch) {
      const id = Number(uploadFileMatch[1]);
      if (!Number.isInteger(id) || id <= 0) {
        return json({ error: 'Invalid upload ID.' }, 400, true);
      }

      const existing = await db
        .prepare('SELECT * FROM uploads WHERE id = ?')
        .bind(id)
        .first<RawUploadRow>();
      if (!existing) {
        return json({ error: 'Upload not found.' }, 404, true);
      }

      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        return json({ error: 'Invalid multipart form data.' }, 400, true);
      }

      const mediaEntry = formData.get('media');
      const mediaFile = isUploadedFile(mediaEntry) && mediaEntry.size > 0 ? mediaEntry : null;
      const imageUrlEntry = formData.get('imageUrl') ?? formData.get('embedImageUrl');
      const imageUrlRaw = typeof imageUrlEntry === 'string' ? imageUrlEntry.trim() : '';
      const youtubeEntry = formData.get('youtubeUrl');
      const youtubeUrlRaw = typeof youtubeEntry === 'string' ? youtubeEntry.trim() : '';

      if (!mediaFile && !imageUrlRaw && !youtubeUrlRaw) {
        return json(
          { error: 'Provide a replacement photograph, embedded image URL, or YouTube URL.' },
          400,
          true
        );
      }

      let newMediaType = existing.media_type;
      let newMediaKey = existing.media_key;
      let newMediaMime = existing.media_mime;
      let newMediaSize = Number(existing.media_size);
      let newOrigName = existing.original_filename;

      if (youtubeUrlRaw) {
        const parsedYt = parseYouTubeUrl(youtubeUrlRaw);
        if (!parsedYt) {
          return json(
            {
              error:
                'Invalid YouTube URL. Please enter a valid youtube.com or youtu.be video link.',
            },
            400,
            true
          );
        }
        newMediaType = 'video';
        newMediaKey = `youtube:${parsedYt.videoId}`;
        newMediaMime = 'video/youtube';
        newMediaSize = 0;
        newOrigName = parsedYt.watchUrl;
      } else if (imageUrlRaw) {
        const parsedImg = parseExternalImageUrl(imageUrlRaw);
        if (!parsedImg) {
          return json(
            { error: 'Invalid image URL. Please enter an https:// or http:// link.' },
            400,
            true
          );
        }
        newMediaType = 'photo';
        newMediaKey = `embed:${parsedImg}`;
        newMediaMime = 'image/url';
        newMediaSize = 0;
        newOrigName = parsedImg;
      } else if (mediaFile) {
        if (mediaFile.size > MAX_PHOTO_BYTES) {
          return json({ error: 'Uploaded file exceeds the 25MB size limit.' }, 413, true);
        }
        if (!isValidPhoto(mediaFile)) {
          return json(
            {
              error:
                'Only photograph files (JPG, PNG, WebP, GIF) can be uploaded to Cloudflare R2. For videos, link a YouTube URL.',
            },
            400,
            true
          );
        }
        const stored = await uploadPhotoObject(env, localStore, {
          buffer: await mediaFile.arrayBuffer(),
          originalFilename: mediaFile.name,
          mimeType: mediaFile.type,
        });
        newMediaType = 'photo';
        newMediaKey = stored.key;
        newMediaMime = mediaFile.type;
        newMediaSize = mediaFile.size;
        newOrigName = mediaFile.name;
      }

      await db
        .prepare(
          `UPDATE uploads
           SET media_type = ?, media_key = ?, media_mime = ?, media_size = ?, original_filename = ?,
               updated_at = datetime('now')
           WHERE id = ?`
        )
        .bind(newMediaType, newMediaKey, newMediaMime, newMediaSize, newOrigName, id)
        .run();

      if (newMediaType === 'video') {
        await assignHomepageSlot(db, id, 'none');
      }

      if (
        existing.media_key &&
        existing.media_key !== newMediaKey &&
        !existing.media_key.startsWith('youtube:') &&
        !existing.media_key.startsWith('embed:')
      ) {
        await deletePhotoObject(env, localStore, existing.media_key);
      }

      const updated = await db
        .prepare('SELECT * FROM uploads WHERE id = ?')
        .bind(id)
        .first<RawUploadRow>();
      if (!updated) {
        return json({ error: 'Upload not found.' }, 404, true);
      }
      const mapped = await mapUploads(env, [updated]);
      return json({ upload: mapped[0] }, 200, true);
    }

    const uploadIdMatch = /^\/api\/admin\/uploads\/(\d+)$/.exec(path);
    if (uploadIdMatch) {
      const id = Number(uploadIdMatch[1]);
      if (!Number.isInteger(id) || id <= 0) {
        return json({ error: 'Invalid upload ID.' }, 400, true);
      }

      const existing = await db
        .prepare('SELECT * FROM uploads WHERE id = ?')
        .bind(id)
        .first<RawUploadRow>();
      if (!existing) {
        return json({ error: 'Upload not found.' }, 404, true);
      }

      if (method === 'PATCH') {
        const body = await readJsonBody(request);
        const caption =
          typeof body.caption === 'string' ? body.caption.trim() : existing.caption;
        const description =
          typeof body.description === 'string' ? body.description.trim() : existing.description;
        const contributorName =
          typeof body.contributorName === 'string'
            ? body.contributorName.trim()
            : existing.contributor_name;
        const affiliation =
          typeof body.affiliation === 'string' ? body.affiliation.trim() : existing.affiliation;
        const isTopUpload =
          body.isTopUpload !== undefined
            ? parseBool(body.isTopUpload)
              ? 1
              : 0
            : Number(existing.is_top_upload);
        const status =
          body.status === 'draft' || body.status === 'published' ? body.status : existing.status;
        const uploadDate =
          body.uploadDate !== undefined
            ? getSafeDateString(body.uploadDate)
            : existing.upload_date;

        const hasCategoryUpdate = body.categoryIds !== undefined;
        const categoryIds = hasCategoryUpdate ? parseCategoryIds(body.categoryIds) : [];

        if (!caption || !contributorName || !affiliation) {
          return json(
            { error: 'Caption, contributor name, and school/division/region cannot be empty.' },
            400,
            true
          );
        }

        if (hasCategoryUpdate && categoryIds.length === 0) {
          return json({ error: 'At least one category must remain assigned.' }, 400, true);
        }

        const stmts = [
          db
            .prepare(
              `UPDATE uploads
               SET caption = ?, description = ?, contributor_name = ?, affiliation = ?,
                   is_top_upload = ?, status = ?, upload_date = ?, updated_at = datetime('now')
               WHERE id = ?`
            )
            .bind(
              caption,
              description,
              contributorName,
              affiliation,
              isTopUpload,
              status,
              uploadDate,
              id
            ),
        ];

        if (hasCategoryUpdate) {
          stmts.push(db.prepare('DELETE FROM upload_categories WHERE upload_id = ?').bind(id));
          for (const catId of categoryIds) {
            stmts.push(
              db
                .prepare(
                  'INSERT OR IGNORE INTO upload_categories (upload_id, category_id) VALUES (?, ?)'
                )
                .bind(id, catId)
            );
          }
        }

        const hasHomepageSlotUpdate = body.homepageSlot !== undefined;
        const requestedSlot =
          body.homepageSlot === 'hero' || body.homepageSlot === 'about'
            ? body.homepageSlot
            : 'none';

        if (hasHomepageSlotUpdate && (requestedSlot === 'hero' || requestedSlot === 'about')) {
          if (existing.media_type !== 'photo') {
            return json(
              { error: 'Only photograph uploads can be assigned to a homepage slot.' },
              400,
              true
            );
          }
          if (status !== 'published') {
            return json(
              { error: 'Only published photographs can be assigned to a homepage slot.' },
              400,
              true
            );
          }
        }

        await db.batch(stmts);

        if (status === 'draft') {
          await assignHomepageSlot(db, id, 'none');
        } else if (hasHomepageSlotUpdate) {
          await assignHomepageSlot(db, id, requestedSlot);
        }

        const updated = await db
          .prepare('SELECT * FROM uploads WHERE id = ?')
          .bind(id)
          .first<RawUploadRow>();
        if (!updated) {
          return json({ error: 'Upload not found.' }, 404, true);
        }
        const mapped = await mapUploads(env, [updated]);
        return json({ upload: mapped[0] }, 200, true);
      }

      if (method === 'DELETE') {
        await ensureHomepageSlotsTable(db);
        await db.batch([
          db.prepare('DELETE FROM homepage_slots WHERE upload_id = ?').bind(id),
          db.prepare('DELETE FROM upload_categories WHERE upload_id = ?').bind(id),
          db.prepare('DELETE FROM uploads WHERE id = ?').bind(id),
        ]);

        await deletePhotoObject(env, localStore, existing.media_key);
        if (existing.supporting_doc_key) {
          await deletePhotoObject(env, localStore, existing.supporting_doc_key);
        }
        return json({ ok: true }, 200, true);
      }
    }

    // =========================================================================
    // PROTECTED CATEGORY MANAGEMENT
    // =========================================================================
    if (method === 'POST' && path === '/api/admin/categories') {
      const body = await readJsonBody(request);
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > 80) {
        return json({ error: 'Category name is required (max 80 characters).' }, 400, true);
      }

      const slug = slugifyCategory(name);
      const duplicate = await db
        .prepare('SELECT id FROM categories WHERE lower(name) = lower(?) OR slug = ?')
        .bind(name, slug)
        .first<{ id: number }>();

      if (duplicate) {
        return json({ error: 'A category with this name already exists.' }, 409, true);
      }

      const maxRow = await db
        .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM categories')
        .first<{ max_order: number }>();
      const nextOrder = Number(maxRow?.max_order ?? 0) + 1;

      const info = await db
        .prepare(
          `INSERT INTO categories (name, slug, sort_order, created_at)
           VALUES (?, ?, ?, datetime('now'))`
        )
        .bind(name, slug, nextOrder)
        .run();

      const createdId = Number(info.meta?.last_row_id || 0);
      const created = await db
        .prepare('SELECT * FROM categories WHERE id = ?')
        .bind(createdId)
        .first<RawCategoryRow>();
      if (!created) {
        throw new Error('Failed to load created category.');
      }
      return json({ category: mapCategory(created) }, 201, true);
    }

    const categoryIdMatch = /^\/api\/admin\/categories\/(\d+)$/.exec(path);
    if (categoryIdMatch) {
      const id = Number(categoryIdMatch[1]);
      if (!Number.isInteger(id) || id <= 0) {
        return json({ error: 'Invalid category ID.' }, 400, true);
      }

      const existing = await db
        .prepare('SELECT * FROM categories WHERE id = ?')
        .bind(id)
        .first<RawCategoryRow>();
      if (!existing) {
        return json({ error: 'Category not found.' }, 404, true);
      }

      if (method === 'PATCH') {
        const body = await readJsonBody(request);
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name || name.length > 80) {
          return json({ error: 'Category name is required (max 80 characters).' }, 400, true);
        }

        const slug = slugifyCategory(name);
        const conflict = await db
          .prepare('SELECT id FROM categories WHERE (lower(name) = lower(?) OR slug = ?) AND id != ?')
          .bind(name, slug, id)
          .first<{ id: number }>();
        if (conflict) {
          return json({ error: 'Another category already uses that name.' }, 409, true);
        }

        await db
          .prepare('UPDATE categories SET name = ?, slug = ? WHERE id = ?')
          .bind(name, slug, id)
          .run();

        const updated = await db
          .prepare('SELECT * FROM categories WHERE id = ?')
          .bind(id)
          .first<RawCategoryRow>();
        if (!updated) {
          return json({ error: 'Category not found.' }, 404, true);
        }
        return json({ category: mapCategory(updated) }, 200, true);
      }

      if (method === 'DELETE') {
        await db.batch([
          db.prepare('DELETE FROM upload_categories WHERE category_id = ?').bind(id),
          db.prepare('DELETE FROM categories WHERE id = ?').bind(id),
        ]);
        return json({ ok: true }, 200, true);
      }
    }

    // =========================================================================
    // PROTECTED RESOLUTION MANAGEMENT
    // =========================================================================
    if (method === 'GET' && path === '/api/admin/resolutions') {
      const type = (url.searchParams.get('type') || '').trim();
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (type === 'adopted' || type === 'deliberation') {
        conditions.push('type = ?');
        params.push(type);
      }

      const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await db
        .prepare(
          `SELECT * FROM resolutions ${whereSql} ORDER BY resolution_date DESC, created_at DESC`
        )
        .bind(...params)
        .all<RawResolutionRow>();

      return json({ resolutions: rows.results.map((r) => mapResolution(env, r)) }, 200, true);
    }

    if (method === 'POST' && path === '/api/admin/resolutions') {
      const body = await readJsonBody(request);
      const type = body.type === 'deliberation' ? 'deliberation' : 'adopted';
      const resolutionNumber =
        typeof body.resolutionNumber === 'string' ? body.resolutionNumber.trim() : '';
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      const resolutionDate = getSafeDateString(body.resolutionDate);
      const gdriveRaw = typeof body.gdriveUrl === 'string' ? body.gdriveUrl.trim() : '';

      if (!title || !description) {
        return json({ error: 'Title and brief description are required.' }, 400, true);
      }
      if (type === 'adopted' && !resolutionNumber) {
        return json({ error: 'Resolution number is required for adopted resolutions.' }, 400, true);
      }

      const gdriveUrl = parseGoogleDriveUrl(gdriveRaw);
      if (!gdriveUrl) {
        return json(
          {
            error:
              'A valid Google Drive link (drive.google.com or docs.google.com) is required.',
          },
          400,
          true
        );
      }

      const info = await db
        .prepare(
          `INSERT INTO resolutions (
            type, resolution_number, title, description, resolution_date,
            document_key, document_name, document_mime, document_size,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'text/x-gdrive-link', 0, datetime('now'), datetime('now'))`
        )
        .bind(
          type,
          resolutionNumber,
          title,
          description,
          resolutionDate,
          gdriveUrl,
          'Google Drive Document'
        )
        .run();

      const createdId = Number(info.meta?.last_row_id || 0);
      const created = await db
        .prepare('SELECT * FROM resolutions WHERE id = ?')
        .bind(createdId)
        .first<RawResolutionRow>();
      if (!created) {
        throw new Error('Failed to load created resolution.');
      }

      return json({ resolution: mapResolution(env, created) }, 201, true);
    }

    const resolutionIdMatch = /^\/api\/admin\/resolutions\/(\d+)$/.exec(path);
    if (resolutionIdMatch) {
      const id = Number(resolutionIdMatch[1]);
      if (!Number.isInteger(id) || id <= 0) {
        return json({ error: 'Invalid resolution ID.' }, 400, true);
      }

      const existing = await db
        .prepare('SELECT * FROM resolutions WHERE id = ?')
        .bind(id)
        .first<RawResolutionRow>();
      if (!existing) {
        return json({ error: 'Resolution not found.' }, 404, true);
      }

      if (method === 'PATCH') {
        const body = await readJsonBody(request);
        const resolutionNumber =
          typeof body.resolutionNumber === 'string'
            ? body.resolutionNumber.trim()
            : existing.resolution_number;
        const title = typeof body.title === 'string' ? body.title.trim() : existing.title;
        const description =
          typeof body.description === 'string' ? body.description.trim() : existing.description;
        const resolutionDate =
          body.resolutionDate !== undefined
            ? getSafeDateString(body.resolutionDate)
            : existing.resolution_date;

        let documentKey = existing.document_key;
        if (typeof body.gdriveUrl === 'string' && body.gdriveUrl.trim()) {
          const parsedGdrive = parseGoogleDriveUrl(body.gdriveUrl);
          if (!parsedGdrive) {
            return json(
              {
                error:
                  'A valid Google Drive link (drive.google.com or docs.google.com) is required.',
              },
              400,
              true
            );
          }
          documentKey = parsedGdrive;
        }

        if (!title || !description) {
          return json({ error: 'Title and description cannot be empty.' }, 400, true);
        }

        await db
          .prepare(
            `UPDATE resolutions
             SET resolution_number = ?, title = ?, description = ?, resolution_date = ?,
                 document_key = ?, updated_at = datetime('now')
             WHERE id = ?`
          )
          .bind(resolutionNumber, title, description, resolutionDate, documentKey, id)
          .run();

        const updated = await db
          .prepare('SELECT * FROM resolutions WHERE id = ?')
          .bind(id)
          .first<RawResolutionRow>();
        if (!updated) {
          return json({ error: 'Resolution not found.' }, 404, true);
        }
        return json({ resolution: mapResolution(env, updated) }, 200, true);
      }

      if (method === 'DELETE') {
        await db.prepare('DELETE FROM resolutions WHERE id = ?').bind(id).run();
        if (existing.document_key && !existing.document_key.startsWith('http')) {
          await deletePhotoObject(env, localStore, existing.document_key);
        }
        return json({ ok: true }, 200, true);
      }
    }

    // =========================================================================
    // PROTECTED MAIN PAGE TEXT MANAGEMENT
    // =========================================================================
    if (method === 'PUT' && path === '/api/admin/site-content') {
      await ensureSiteContentTable(db);
      const body = await readJsonBody(request);

      if (body.reset === true) {
        await db.prepare('DELETE FROM site_content').run();
        const resetContent = await readSiteContent(db);
        return json({ content: resetContent }, 200, true);
      }

      const incoming =
        typeof body.content === 'object' && body.content !== null
          ? (body.content as Record<string, unknown>)
          : null;

      if (!incoming) {
        return json({ error: 'Content payload is required.' }, 400, true);
      }

      const stmts = [];
      for (const key of SITE_CONTENT_KEYS) {
        if (typeof incoming[key] === 'string') {
          const val = incoming[key].trim().slice(0, 5000);
          if (!val && !OPTIONAL_SITE_CONTENT_KEYS.has(key)) {
            return json({ error: `Field "${key}" cannot be left empty.` }, 400, true);
          }
          stmts.push(
            db
              .prepare(
                `INSERT INTO site_content (content_key, content_value, updated_at)
                 VALUES (?, ?, datetime('now'))
                 ON CONFLICT(content_key) DO UPDATE SET content_value = excluded.content_value, updated_at = excluded.updated_at`
              )
              .bind(key, val)
          );
        }
      }

      if (stmts.length > 0) {
        await db.batch(stmts);
      }

      const updatedContent = await readSiteContent(db);
      return json({ content: updatedContent }, 200, true);
    }

    return json({ error: 'API route not found.' }, 404);
  } catch (err) {
    console.error('API error:', err);
    return json({ error: 'Unexpected server error.' }, 500);
  }
}
