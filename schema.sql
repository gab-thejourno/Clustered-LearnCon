-- Schema for Clustered Regional Learners Convergence – Cluster 4 (Mindanao Cluster)
-- Paste directly into the Cloudflare D1 Console or apply via:
--   npx wrangler d1 execute <YOUR_D1_DATABASE_NAME> --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS admin_auth (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  password_hash TEXT NOT NULL,
  token_version INTEGER NOT NULL DEFAULT 1,
  is_initial_password INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_config (
  config_key TEXT PRIMARY KEY,
  config_value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS uploads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  caption TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  contributor_name TEXT NOT NULL,
  affiliation TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('photo', 'video')),
  media_key TEXT NOT NULL,
  media_mime TEXT NOT NULL,
  media_size INTEGER NOT NULL DEFAULT 0,
  original_filename TEXT NOT NULL,
  supporting_doc_key TEXT NOT NULL DEFAULT '',
  supporting_doc_name TEXT NOT NULL DEFAULT '',
  supporting_doc_mime TEXT NOT NULL DEFAULT '',
  is_top_upload INTEGER NOT NULL DEFAULT 0 CHECK (is_top_upload IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published')),
  upload_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS upload_categories (
  upload_id INTEGER NOT NULL,
  category_id INTEGER NOT NULL,
  PRIMARY KEY (upload_id, category_id),
  FOREIGN KEY (upload_id) REFERENCES uploads(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS homepage_slots (
  slot TEXT PRIMARY KEY CHECK (slot IN ('hero', 'about')),
  upload_id INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (upload_id) REFERENCES uploads(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public_submissions (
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
);

CREATE TABLE IF NOT EXISTS site_content (
  content_key TEXT PRIMARY KEY,
  content_value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS resolutions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('adopted', 'deliberation')),
  resolution_number TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  resolution_date TEXT NOT NULL,
  document_key TEXT NOT NULL,
  document_name TEXT NOT NULL,
  document_mime TEXT NOT NULL,
  document_size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_uploads_status_date ON uploads(status, upload_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_uploads_top ON uploads(status, is_top_upload, upload_date DESC);
CREATE INDEX IF NOT EXISTS idx_resolutions_type_date ON resolutions(type, resolution_date DESC, created_at DESC);

-- Initial Secretariat credential (salted PBKDF2-SHA256 hash; overridden when ADMIN_PASSWORD is set)
INSERT OR IGNORE INTO admin_auth (id, password_hash, token_version, is_initial_password, updated_at)
VALUES (
  1,
  'pbkdf2$100000$625f2f2f69fb0d00558e3b7f83af5425$73b77649e6b8964ce947c9368f713ff78bd36265e5aa98ec25024ce65c8741e1',
  1,
  1,
  datetime('now')
);

-- Default Cluster 4 convergence categories
INSERT OR IGNORE INTO categories (name, slug, sort_order, created_at) VALUES
  ('Opening Program', 'opening-program', 1, datetime('now')),
  ('Leadership and Governance', 'leadership-and-governance', 2, datetime('now')),
  ('Learner Participation', 'learner-participation', 3, datetime('now')),
  ('Workshops and Training', 'workshops-and-training', 4, datetime('now')),
  ('Regional Presentations', 'regional-presentations', 5, datetime('now')),
  ('Cultural Activities', 'cultural-activities', 6, datetime('now')),
  ('Team Building', 'team-building', 7, datetime('now')),
  ('Documentation', 'documentation', 8, datetime('now')),
  ('Other Activities', 'other-activities', 9, datetime('now'));
