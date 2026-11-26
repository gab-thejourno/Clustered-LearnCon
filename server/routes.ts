import express, { type Request, type Response } from 'express';
import multer from 'multer';
import path from 'path';
import type {
  AdminOverview,
  Category,
  PublicStats,
  ResolutionItem,
  UploadItem,
} from '../src/types.ts';
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  getAuthRecord,
  hashPassword,
  issueSessionToken,
  requireAuth,
  verifyAdminPassword,
} from './auth.ts';
import { db, slugifyCategory } from './db.ts';
import {
  buildMediaAccessUrl,
  deleteObject,
  getStorageStatus,
  isValidStorageKey,
  readObjectStream,
  uploadObject,
} from './storage.ts';

import { parseGoogleDriveUrl } from '../src/lib/gdrive.ts';
import {
  extractYouTubeIdFromMediaKey,
  parseYouTubeUrl,
} from '../src/lib/youtube.ts';

const PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const PHOTO_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB max per photograph upload
    files: 1,
  },
});

function isValidPhoto(file: Express.Multer.File): boolean {
  const ext = path.extname(file.originalname).toLowerCase();
  return PHOTO_MIMES.has(file.mimetype) && PHOTO_EXTS.has(ext);
}

interface RawCategoryRow {
  id: number;
  name: string;
  slug: string;
  sort_order: number;
  created_at: string;
  upload_count?: number;
  published_count?: number;
}

interface RawUploadRow {
  id: number;
  caption: string;
  description: string;
  contributor_name: string;
  affiliation: string;
  media_type: 'photo' | 'video';
  media_key: string;
  media_mime: string;
  media_size: number;
  original_filename: string;
  supporting_doc_key: string;
  supporting_doc_name: string;
  supporting_doc_mime: string;
  is_top_upload: number;
  status: 'draft' | 'published';
  upload_date: string;
  created_at: string;
  updated_at: string;
}

interface RawResolutionRow {
  id: number;
  type: 'adopted' | 'deliberation';
  resolution_number: string;
  title: string;
  description: string;
  resolution_date: string;
  document_key: string;
  document_name: string;
  document_mime: string;
  document_size: number;
  created_at: string;
  updated_at: string;
}

function mapCategory(row: RawCategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sortOrder: row.sort_order,
    uploadCount: row.upload_count,
    publishedCount: row.published_count,
    createdAt: row.created_at,
  };
}

function fetchCategoriesForUploads(uploadIds: number[]): Map<number, Category[]> {
  const map = new Map<number, Category[]>();
  if (uploadIds.length === 0) return map;

  const placeholders = uploadIds.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT uc.upload_id, c.id, c.name, c.slug, c.sort_order, c.created_at
       FROM upload_categories uc
       JOIN categories c ON c.id = uc.category_id
       WHERE uc.upload_id IN (${placeholders})
       ORDER BY c.sort_order ASC, c.name ASC`
    )
    .all(...uploadIds) as Array<RawCategoryRow & { upload_id: number }>;

  for (const r of rows) {
    const list = map.get(r.upload_id) || [];
    list.push(mapCategory(r));
    map.set(r.upload_id, list);
  }
  return map;
}

function mapUploads(rows: RawUploadRow[]): UploadItem[] {
  const catMap = fetchCategoriesForUploads(rows.map((r) => r.id));
  return rows.map((r) => {
    const ytId = extractYouTubeIdFromMediaKey(r.media_key);
    return {
      id: r.id,
      caption: r.caption,
      description: r.description,
      contributorName: r.contributor_name,
      affiliation: r.affiliation,
      mediaType: r.media_type,
      mediaKey: r.media_key,
      mediaUrl: ytId
        ? `https://www.youtube.com/embed/${ytId}?rel=0`
        : buildMediaAccessUrl(r.media_key),
      mediaMime: r.media_mime,
      mediaSize: r.media_size,
      originalFilename: r.original_filename,
      youtubeId: ytId || undefined,
      youtubeWatchUrl: ytId ? `https://www.youtube.com/watch?v=${ytId}` : undefined,
      youtubeThumbnailUrl: ytId
        ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`
        : undefined,
      supportingDocKey: r.supporting_doc_key,
      supportingDocUrl: r.supporting_doc_key
        ? buildMediaAccessUrl(r.supporting_doc_key, true)
        : '',
      supportingDocName: r.supporting_doc_name,
      supportingDocMime: r.supporting_doc_mime,
      isTopUpload: r.is_top_upload === 1,
      status: r.status,
      uploadDate: r.upload_date,
      categories: catMap.get(r.id) || [],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });
}

function mapResolution(row: RawResolutionRow): ResolutionItem {
  const isExternalGdrive =
    row.document_key.startsWith('https://') || row.document_key.startsWith('http://');
  const resolvedUrl = isExternalGdrive
    ? row.document_key
    : buildMediaAccessUrl(row.document_key, false);

  return {
    id: row.id,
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
    documentSize: row.document_size,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseCategoryIds(input: unknown): number[] {
  if (Array.isArray(input)) {
    return input
      .map((v) => Number(v))
      .filter((n) => Number.isInteger(n) && n > 0);
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .map((v) => Number(v))
            .filter((n) => Number.isInteger(n) && n > 0);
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

export function createApiRouter() {
  const router = express.Router();

  router.get('/health', (_req: Request, res: Response) => {
    const storage = getStorageStatus();
    res.json({ ok: true, storageMode: storage.mode });
  });

  // =========================================================================
  // PUBLIC STORAGE STREAMING ENDPOINT (Supports HTTP Range for videos & PDFs)
  // =========================================================================
  router.get('/storage/file', async (req: Request, res: Response) => {
    const key = typeof req.query.key === 'string' ? req.query.key : '';
    const download = req.query.download === '1';

    if (!isValidStorageKey(key)) {
      res.status(400).json({ error: 'Invalid file key' });
      return;
    }

    try {
      const rangeHeader = req.headers.range;
      const obj = await readObjectStream(key, rangeHeader);
      if (!obj) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      const filename = path.basename(key).replace(/^[0-9a-f-]+-/i, '') || 'file';
      res.setHeader('Content-Type', obj.contentType);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader(
        'Content-Disposition',
        `${download ? 'attachment' : 'inline'}; filename="${filename.replace(/"/g, '')}"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (obj.range) {
        res.status(206);
        res.setHeader(
          'Content-Range',
          `bytes ${obj.range.start}-${obj.range.end}/${obj.totalLength}`
        );
        res.setHeader('Content-Length', String(obj.contentLength));
      } else if (obj.contentLength > 0) {
        res.status(200);
        res.setHeader('Content-Length', String(obj.contentLength));
      }

      obj.stream.on('error', () => {
        if (!res.headersSent) {
          res.status(500).end();
        }
      });
      obj.stream.pipe(res);
    } catch {
      res.status(500).json({ error: 'Failed to retrieve file' });
    }
  });

  // =========================================================================
  // PUBLIC CATEGORIES, STATS, GALLERY, TOP UPLOADS & RESOLUTIONS
  // =========================================================================
  router.get('/categories', (_req: Request, res: Response) => {
    const rows = db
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
      .all() as RawCategoryRow[];

    res.json({ categories: rows.map(mapCategory) });
  });

  router.get('/stats/public', (_req: Request, res: Response) => {
    const publishedUploads = (
      db.prepare("SELECT COUNT(*) AS cnt FROM uploads WHERE status = 'published'").get() as {
        cnt: number;
      }
    ).cnt;
    const topUploads = (
      db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM uploads WHERE status = 'published' AND is_top_upload = 1"
        )
        .get() as { cnt: number }
    ).cnt;
    const categories = (
      db.prepare('SELECT COUNT(*) AS cnt FROM categories').get() as { cnt: number }
    ).cnt;
    const adoptedResolutions = (
      db
        .prepare("SELECT COUNT(*) AS cnt FROM resolutions WHERE type = 'adopted'")
        .get() as { cnt: number }
    ).cnt;
    const deliberationResolutions = (
      db
        .prepare("SELECT COUNT(*) AS cnt FROM resolutions WHERE type = 'deliberation'")
        .get() as { cnt: number }
    ).cnt;

    const payload: PublicStats = {
      publishedUploads,
      topUploads,
      categories,
      adoptedResolutions,
      deliberationResolutions,
    };
    res.json(payload);
  });

  router.get('/uploads/top', (_req: Request, res: Response) => {
    const rows = db
      .prepare(
        `SELECT * FROM uploads
         WHERE status = 'published' AND is_top_upload = 1
         ORDER BY upload_date DESC, created_at DESC`
      )
      .all() as RawUploadRow[];
    res.json({ uploads: mapUploads(rows) });
  });

  router.get('/uploads', (req: Request, res: Response) => {
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const categorySlug =
      typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const mediaType =
      typeof req.query.mediaType === 'string' ? req.query.mediaType.trim() : '';
    const sort = req.query.sort === 'asc' ? 'ASC' : 'DESC';
    const limit = Math.min(Math.max(Number(req.query.limit) || 12, 1), 60);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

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

    const countRow = db
      .prepare(`SELECT COUNT(DISTINCT u.id) AS total FROM uploads u ${joinSql} ${whereSql}`)
      .get(...params) as { total: number };

    const rows = db
      .prepare(
        `SELECT DISTINCT u.* FROM uploads u ${joinSql} ${whereSql}
         ORDER BY u.upload_date ${sort}, u.created_at ${sort}
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset) as RawUploadRow[];

    res.json({
      uploads: mapUploads(rows),
      total: countRow.total,
      hasMore: offset + rows.length < countRow.total,
    });
  });

  router.get('/resolutions', (req: Request, res: Response) => {
    const type = typeof req.query.type === 'string' ? req.query.type.trim() : '';
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';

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
    const rows = db
      .prepare(
        `SELECT * FROM resolutions ${whereSql}
         ORDER BY resolution_date DESC, created_at DESC`
      )
      .all(...params) as RawResolutionRow[];

    res.json({ resolutions: rows.map(mapResolution) });
  });

  // =========================================================================
  // AUTHENTICATION ROUTES
  // =========================================================================
  router.post('/auth/login', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkLoginRateLimit(clientIp)) {
      res
        .status(429)
        .json({ error: 'Too many login attempts. Please wait a few minutes and try again.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Administrator password is required.' });
      return;
    }

    const result = verifyAdminPassword(password);
    if (!result.valid) {
      res.status(401).json({ error: 'Invalid administrator password.' });
      return;
    }

    clearLoginRateLimit(clientIp);
    const token = issueSessionToken(result.tokenVersion);
    res.json({
      token,
      isInitialPassword: result.isInitialPassword,
    });
  });

  router.get('/auth/session', requireAuth, (_req: Request, res: Response) => {
    const auth = getAuthRecord();
    const envOverride = Boolean(process.env.ADMIN_PASSCODE?.trim());
    res.json({
      authenticated: true,
      isInitialPassword: !envOverride && auth.is_initial_password === 1,
    });
  });

  router.post('/auth/logout', requireAuth, (_req: Request, res: Response) => {
    db.prepare(
      "UPDATE admin_auth SET token_version = token_version + 1, updated_at = datetime('now') WHERE id = 1"
    ).run();
    res.json({ ok: true });
  });

  router.post('/auth/change-password', requireAuth, (req: Request, res: Response) => {
    if (process.env.ADMIN_PASSCODE?.trim()) {
      res.status(400).json({
        error:
          'Password is currently managed via the ADMIN_PASSCODE environment variable. Update it in your deployment environment settings.',
      });
      return;
    }

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Current and new passwords are required.' });
      return;
    }

    if (newPassword.length < 10) {
      res.status(400).json({ error: 'New password must be at least 10 characters long.' });
      return;
    }

    const check = verifyAdminPassword(currentPassword);
    if (!check.valid) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const newHash = hashPassword(newPassword);
    db.prepare(
      `UPDATE admin_auth
       SET password_hash = ?, token_version = token_version + 1, is_initial_password = 0, updated_at = datetime('now')
       WHERE id = 1`
    ).run(newHash);

    const updated = getAuthRecord();
    const token = issueSessionToken(updated.token_version);
    res.json({ ok: true, token, isInitialPassword: false });
  });

  // =========================================================================
  // PROTECTED SECRETARIAT ADMIN ROUTES
  // =========================================================================
  router.get('/admin/overview', requireAuth, (_req: Request, res: Response) => {
    const totalUploads = (
      db.prepare('SELECT COUNT(*) AS cnt FROM uploads').get() as { cnt: number }
    ).cnt;
    const publishedUploads = (
      db.prepare("SELECT COUNT(*) AS cnt FROM uploads WHERE status = 'published'").get() as {
        cnt: number;
      }
    ).cnt;
    const draftUploads = (
      db.prepare("SELECT COUNT(*) AS cnt FROM uploads WHERE status = 'draft'").get() as {
        cnt: number;
      }
    ).cnt;
    const topUploads = (
      db.prepare('SELECT COUNT(*) AS cnt FROM uploads WHERE is_top_upload = 1').get() as {
        cnt: number;
      }
    ).cnt;
    const categories = (
      db.prepare('SELECT COUNT(*) AS cnt FROM categories').get() as { cnt: number }
    ).cnt;
    const adoptedResolutions = (
      db
        .prepare("SELECT COUNT(*) AS cnt FROM resolutions WHERE type = 'adopted'")
        .get() as { cnt: number }
    ).cnt;
    const deliberationResolutions = (
      db
        .prepare("SELECT COUNT(*) AS cnt FROM resolutions WHERE type = 'deliberation'")
        .get() as { cnt: number }
    ).cnt;

    const storage = getStorageStatus();
    const auth = getAuthRecord();
    const envOverride = Boolean(process.env.ADMIN_PASSCODE?.trim());

    const overview: AdminOverview = {
      totalUploads,
      publishedUploads,
      draftUploads,
      topUploads,
      categories,
      adoptedResolutions,
      deliberationResolutions,
      storageMode: storage.mode,
      r2BucketName: storage.r2BucketName,
      isInitialPassword: !envOverride && auth.is_initial_password === 1,
    };
    res.json(overview);
  });

  router.get('/admin/uploads', requireAuth, (req: Request, res: Response) => {
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const categoryId = Number(req.query.categoryId) || 0;
    const topOnly = req.query.topOnly === 'true';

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
    const rows = db
      .prepare(
        `SELECT DISTINCT u.* FROM uploads u ${joinSql} ${whereSql}
         ORDER BY u.upload_date DESC, u.created_at DESC`
      )
      .all(...params) as RawUploadRow[];

    res.json({ uploads: mapUploads(rows) });
  });

  router.post(
    '/admin/uploads',
    requireAuth,
    uploadMemory.single('media'),
    async (req: Request, res: Response) => {
      const mediaFile = req.file;
      const youtubeUrlRaw =
        typeof req.body?.youtubeUrl === 'string' ? req.body.youtubeUrl.trim() : '';

      if (!mediaFile && !youtubeUrlRaw) {
        res.status(400).json({
          error: 'Please upload a photograph or provide a YouTube video URL.',
        });
        return;
      }

      if (mediaFile && youtubeUrlRaw) {
        res.status(400).json({
          error: 'Submit either a photograph file or a YouTube video link, not both.',
        });
        return;
      }

      let mediaType: 'photo' | 'video' = 'photo';
      let parsedYt: ReturnType<typeof parseYouTubeUrl> = null;

      if (youtubeUrlRaw) {
        parsedYt = parseYouTubeUrl(youtubeUrlRaw);
        if (!parsedYt) {
          res.status(400).json({
            error:
              'Invalid YouTube URL. Please enter a valid youtube.com or youtu.be video link.',
          });
          return;
        }
        mediaType = 'video';
      } else if (mediaFile) {
        if (!isValidPhoto(mediaFile)) {
          res.status(400).json({
            error:
              'Only photograph files (JPG, PNG, WebP, GIF) can be uploaded to Cloudflare R2. For videos, link a YouTube URL.',
          });
          return;
        }
        mediaType = 'photo';
      }

      const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const contributorName =
        typeof req.body?.contributorName === 'string' ? req.body.contributorName.trim() : '';
      const affiliation =
        typeof req.body?.affiliation === 'string' ? req.body.affiliation.trim() : '';
      const categoryIds = parseCategoryIds(req.body?.categoryIds);
      const isTopUpload = parseBool(req.body?.isTopUpload) ? 1 : 0;
      const status = req.body?.status === 'draft' ? 'draft' : 'published';
      const uploadDate = getSafeDateString(req.body?.uploadDate);

      if (!caption || !contributorName || !affiliation) {
        res.status(400).json({
          error: 'Caption, contributor name, and school/division/region are required.',
        });
        return;
      }

      if (categoryIds.length === 0) {
        res.status(400).json({ error: 'Please select at least one category.' });
        return;
      }

      let mediaStoredKey = '';
      let mediaMime = '';
      let mediaSize = 0;
      let originalFilename = '';

      try {
        if (mediaType === 'video' && parsedYt) {
          mediaStoredKey = `youtube:${parsedYt.videoId}`;
          mediaMime = 'video/youtube';
          mediaSize = 0;
          originalFilename = parsedYt.watchUrl;
        } else if (mediaFile) {
          const storedMedia = await uploadObject({
            prefix: 'photos',
            buffer: mediaFile.buffer,
            originalFilename: mediaFile.originalname,
            mimeType: mediaFile.mimetype,
          });
          mediaStoredKey = storedMedia.key;
          mediaMime = mediaFile.mimetype;
          mediaSize = mediaFile.size;
          originalFilename = mediaFile.originalname;
        }

        const insertTx = db.transaction(() => {
          const info = db
            .prepare(
              `INSERT INTO uploads (
                caption, description, contributor_name, affiliation,
                media_type, media_key, media_mime, media_size, original_filename,
                supporting_doc_key, supporting_doc_name, supporting_doc_mime,
                is_top_upload, status, upload_date, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', '', ?, ?, ?, datetime('now'), datetime('now'))`
            )
            .run(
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
            );

          const uploadId = Number(info.lastInsertRowid);
          const linkStmt = db.prepare(
            'INSERT OR IGNORE INTO upload_categories (upload_id, category_id) VALUES (?, ?)'
          );
          for (const catId of categoryIds) {
            linkStmt.run(uploadId, catId);
          }
          return uploadId;
        });

        const newId = insertTx();
        const created = db.prepare('SELECT * FROM uploads WHERE id = ?').get(newId) as RawUploadRow;
        res.status(201).json({ upload: mapUploads([created])[0] });
      } catch (err) {
        if (mediaStoredKey && !mediaStoredKey.startsWith('youtube:')) {
          await deleteObject(mediaStoredKey);
        }
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to store uploaded media.',
        });
      }
    }
  );

  router.patch('/admin/uploads/:id', requireAuth, (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid upload ID.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM uploads WHERE id = ?').get(id) as
      | RawUploadRow
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Upload not found.' });
      return;
    }

    const caption =
      typeof req.body?.caption === 'string' ? req.body.caption.trim() : existing.caption;
    const description =
      typeof req.body?.description === 'string'
        ? req.body.description.trim()
        : existing.description;
    const contributorName =
      typeof req.body?.contributorName === 'string'
        ? req.body.contributorName.trim()
        : existing.contributor_name;
    const affiliation =
      typeof req.body?.affiliation === 'string'
        ? req.body.affiliation.trim()
        : existing.affiliation;
    const isTopUpload =
      req.body?.isTopUpload !== undefined
        ? parseBool(req.body.isTopUpload)
          ? 1
          : 0
        : existing.is_top_upload;
    const status =
      req.body?.status === 'draft' || req.body?.status === 'published'
        ? req.body.status
        : existing.status;
    const uploadDate =
      req.body?.uploadDate !== undefined
        ? getSafeDateString(req.body.uploadDate)
        : existing.upload_date;

    const hasCategoryUpdate = req.body?.categoryIds !== undefined;
    const categoryIds = hasCategoryUpdate ? parseCategoryIds(req.body.categoryIds) : [];

    if (!caption || !contributorName || !affiliation) {
      res.status(400).json({
        error: 'Caption, contributor name, and school/division/region cannot be empty.',
      });
      return;
    }

    if (hasCategoryUpdate && categoryIds.length === 0) {
      res.status(400).json({ error: 'At least one category must remain assigned.' });
      return;
    }

    const updateTx = db.transaction(() => {
      db.prepare(
        `UPDATE uploads
         SET caption = ?, description = ?, contributor_name = ?, affiliation = ?,
             is_top_upload = ?, status = ?, upload_date = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        caption,
        description,
        contributorName,
        affiliation,
        isTopUpload,
        status,
        uploadDate,
        id
      );

      if (hasCategoryUpdate) {
        db.prepare('DELETE FROM upload_categories WHERE upload_id = ?').run(id);
        const linkStmt = db.prepare(
          'INSERT OR IGNORE INTO upload_categories (upload_id, category_id) VALUES (?, ?)'
        );
        for (const catId of categoryIds) {
          linkStmt.run(id, catId);
        }
      }
    });

    updateTx();
    const updated = db.prepare('SELECT * FROM uploads WHERE id = ?').get(id) as RawUploadRow;
    res.json({ upload: mapUploads([updated])[0] });
  });

  router.put(
    '/admin/uploads/:id/file',
    requireAuth,
    uploadMemory.single('media'),
    async (req: Request, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid upload ID.' });
        return;
      }

      const existing = db.prepare('SELECT * FROM uploads WHERE id = ?').get(id) as
        | RawUploadRow
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Upload not found.' });
        return;
      }

      const mediaFile = req.file;
      const youtubeUrlRaw =
        typeof req.body?.youtubeUrl === 'string' ? req.body.youtubeUrl.trim() : '';

      if (!mediaFile && !youtubeUrlRaw) {
        res.status(400).json({ error: 'Provide a replacement photograph or YouTube URL.' });
        return;
      }

      let newMediaType = existing.media_type;
      let newMediaKey = existing.media_key;
      let newMediaMime = existing.media_mime;
      let newMediaSize = existing.media_size;
      let newOrigName = existing.original_filename;

      if (youtubeUrlRaw) {
        const parsedYt = parseYouTubeUrl(youtubeUrlRaw);
        if (!parsedYt) {
          res.status(400).json({
            error:
              'Invalid YouTube URL. Please enter a valid youtube.com or youtu.be video link.',
          });
          return;
        }
        newMediaType = 'video';
        newMediaKey = `youtube:${parsedYt.videoId}`;
        newMediaMime = 'video/youtube';
        newMediaSize = 0;
        newOrigName = parsedYt.watchUrl;
      } else if (mediaFile) {
        if (!isValidPhoto(mediaFile)) {
          res.status(400).json({
            error:
              'Only photograph files (JPG, PNG, WebP, GIF) can be uploaded to Cloudflare R2. For videos, link a YouTube URL.',
          });
          return;
        }
        const stored = await uploadObject({
          prefix: 'photos',
          buffer: mediaFile.buffer,
          originalFilename: mediaFile.originalname,
          mimeType: mediaFile.mimetype,
        });
        newMediaType = 'photo';
        newMediaKey = stored.key;
        newMediaMime = mediaFile.mimetype;
        newMediaSize = mediaFile.size;
        newOrigName = mediaFile.originalname;
      }

      db.prepare(
        `UPDATE uploads
         SET media_type = ?, media_key = ?, media_mime = ?, media_size = ?, original_filename = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(newMediaType, newMediaKey, newMediaMime, newMediaSize, newOrigName, id);

      if (
        existing.media_key &&
        existing.media_key !== newMediaKey &&
        !existing.media_key.startsWith('youtube:')
      ) {
        await deleteObject(existing.media_key);
      }

      const updated = db.prepare('SELECT * FROM uploads WHERE id = ?').get(id) as RawUploadRow;
      res.json({ upload: mapUploads([updated])[0] });
    }
  );

  router.delete('/admin/uploads/:id', requireAuth, async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid upload ID.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM uploads WHERE id = ?').get(id) as
      | RawUploadRow
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Upload not found.' });
      return;
    }

    db.prepare('DELETE FROM uploads WHERE id = ?').run(id);
    await deleteObject(existing.media_key);
    if (existing.supporting_doc_key) {
      await deleteObject(existing.supporting_doc_key);
    }
    res.json({ ok: true });
  });

  // =========================================================================
  // PROTECTED CATEGORY MANAGEMENT
  // =========================================================================
  router.post('/admin/categories', requireAuth, (req: Request, res: Response) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 80) {
      res.status(400).json({ error: 'Category name is required (max 80 characters).' });
      return;
    }

    const slug = slugifyCategory(name);
    const duplicate = db
      .prepare('SELECT id FROM categories WHERE lower(name) = lower(?) OR slug = ?')
      .get(name, slug) as { id: number } | undefined;

    if (duplicate) {
      res.status(409).json({ error: 'A category with this name already exists.' });
      return;
    }

    const maxOrder = (
      db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM categories').get() as {
        max_order: number;
      }
    ).max_order;

    const info = db
      .prepare(
        `INSERT INTO categories (name, slug, sort_order, created_at)
         VALUES (?, ?, ?, datetime('now'))`
      )
      .run(name, slug, maxOrder + 1);

    const created = db
      .prepare('SELECT * FROM categories WHERE id = ?')
      .get(info.lastInsertRowid) as RawCategoryRow;

    res.status(201).json({ category: mapCategory(created) });
  });

  router.patch('/admin/categories/:id', requireAuth, (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid category ID.' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 80) {
      res.status(400).json({ error: 'Category name is required (max 80 characters).' });
      return;
    }

    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as
      | RawCategoryRow
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }

    const slug = slugifyCategory(name);
    const conflict = db
      .prepare('SELECT id FROM categories WHERE (lower(name) = lower(?) OR slug = ?) AND id != ?')
      .get(name, slug, id) as { id: number } | undefined;
    if (conflict) {
      res.status(409).json({ error: 'Another category already uses that name.' });
      return;
    }

    db.prepare('UPDATE categories SET name = ?, slug = ? WHERE id = ?').run(name, slug, id);
    const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as RawCategoryRow;
    res.json({ category: mapCategory(updated) });
  });

  router.delete('/admin/categories/:id', requireAuth, (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid category ID.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM categories WHERE id = ?').get(id) as
      | { id: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }

    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // =========================================================================
  // PROTECTED RESOLUTION MANAGEMENT
  // =========================================================================
  router.get('/admin/resolutions', requireAuth, (req: Request, res: Response) => {
    const type = typeof req.query.type === 'string' ? req.query.type.trim() : '';
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (type === 'adopted' || type === 'deliberation') {
      conditions.push('type = ?');
      params.push(type);
    }

    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT * FROM resolutions ${whereSql} ORDER BY resolution_date DESC, created_at DESC`
      )
      .all(...params) as RawResolutionRow[];

    res.json({ resolutions: rows.map(mapResolution) });
  });

  router.post('/admin/resolutions', requireAuth, (req: Request, res: Response) => {
    const type = req.body?.type === 'deliberation' ? 'deliberation' : 'adopted';
    const resolutionNumber =
      typeof req.body?.resolutionNumber === 'string'
        ? req.body.resolutionNumber.trim()
        : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const resolutionDate = getSafeDateString(req.body?.resolutionDate);
    const gdriveRaw =
      typeof req.body?.gdriveUrl === 'string' ? req.body.gdriveUrl.trim() : '';

    if (!title || !description) {
      res.status(400).json({ error: 'Title and brief description are required.' });
      return;
    }
    if (type === 'adopted' && !resolutionNumber) {
      res.status(400).json({ error: 'Resolution number is required for adopted resolutions.' });
      return;
    }

    const gdriveUrl = parseGoogleDriveUrl(gdriveRaw);
    if (!gdriveUrl) {
      res.status(400).json({
        error:
          'A valid Google Drive link (drive.google.com or docs.google.com) is required.',
      });
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO resolutions (
          type, resolution_number, title, description, resolution_date,
          document_key, document_name, document_mime, document_size,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'text/x-gdrive-link', 0, datetime('now'), datetime('now'))`
      )
      .run(
        type,
        resolutionNumber,
        title,
        description,
        resolutionDate,
        gdriveUrl,
        'Google Drive Document'
      );

    const created = db
      .prepare('SELECT * FROM resolutions WHERE id = ?')
      .get(info.lastInsertRowid) as RawResolutionRow;

    res.status(201).json({ resolution: mapResolution(created) });
  });

  router.patch('/admin/resolutions/:id', requireAuth, (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid resolution ID.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM resolutions WHERE id = ?').get(id) as
      | RawResolutionRow
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Resolution not found.' });
      return;
    }

    const resolutionNumber =
      typeof req.body?.resolutionNumber === 'string'
        ? req.body.resolutionNumber.trim()
        : existing.resolution_number;
    const title =
      typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
    const description =
      typeof req.body?.description === 'string'
        ? req.body.description.trim()
        : existing.description;
    const resolutionDate =
      req.body?.resolutionDate !== undefined
        ? getSafeDateString(req.body.resolutionDate)
        : existing.resolution_date;

    let documentKey = existing.document_key;
    if (typeof req.body?.gdriveUrl === 'string' && req.body.gdriveUrl.trim()) {
      const parsedGdrive = parseGoogleDriveUrl(req.body.gdriveUrl);
      if (!parsedGdrive) {
        res.status(400).json({
          error:
            'A valid Google Drive link (drive.google.com or docs.google.com) is required.',
        });
        return;
      }
      documentKey = parsedGdrive;
    }

    if (!title || !description) {
      res.status(400).json({ error: 'Title and description cannot be empty.' });
      return;
    }

    db.prepare(
      `UPDATE resolutions
       SET resolution_number = ?, title = ?, description = ?, resolution_date = ?,
           document_key = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(resolutionNumber, title, description, resolutionDate, documentKey, id);

    const updated = db.prepare('SELECT * FROM resolutions WHERE id = ?').get(id) as RawResolutionRow;
    res.json({ resolution: mapResolution(updated) });
  });

  router.delete('/admin/resolutions/:id', requireAuth, async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid resolution ID.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM resolutions WHERE id = ?').get(id) as
      | RawResolutionRow
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Resolution not found.' });
      return;
    }

    db.prepare('DELETE FROM resolutions WHERE id = ?').run(id);
    if (existing.document_key && !existing.document_key.startsWith('http')) {
      await deleteObject(existing.document_key);
    }
    res.json({ ok: true });
  });

  // Multer error handler
  router.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'Uploaded file exceeds the 120MB size limit.' });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'Unexpected server error.' });
  });

  return router;
}
