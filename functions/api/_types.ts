export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: {
    duration?: number;
    changes?: number;
    last_row_id?: number;
    changed_db?: boolean;
    size_after?: number;
    rows_read?: number;
    rows_written?: number;
  };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec?(query: string): Promise<unknown>;
}

export interface R2ObjectBody {
  body: ReadableStream;
  size: number;
  etag?: string;
  httpMetadata?: {
    contentType?: string;
  };
  writeHttpMetadata?(headers: Headers): void;
}

export interface R2Bucket {
  put(
    key: string,
    value: ArrayBuffer | ReadableStream | string,
    options?: { httpMetadata?: { contentType?: string } }
  ): Promise<unknown>;
  get(
    key: string,
    options?: {
      range?: Headers | { offset?: number; length?: number; suffix?: number };
    }
  ): Promise<R2ObjectBody | null>;
  delete(key: string): Promise<void>;
}

export interface PagesEnv {
  DB: D1Database;
  R2_BUCKET?: R2Bucket;
  ADMIN_PASSWORD?: string;
  ADMIN_PASSCODE?: string;
  SESSION_SECRET?: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET_NAME?: string;
  R2_PUBLIC_URL?: string;
}

export interface PagesEventContext {
  request: Request;
  env: PagesEnv;
  params?: Record<string, string | string[]>;
  waitUntil?: (promise: Promise<unknown>) => void;
  next?: () => Promise<Response>;
}

export interface LocalObjectStore {
  put(key: string, data: ArrayBuffer, contentType: string): Promise<void>;
  get(key: string, rangeHeader?: string | null): Promise<Response | null>;
  del(key: string): Promise<void>;
}

export interface RawCategoryRow {
  id: number;
  name: string;
  slug: string;
  sort_order: number;
  created_at: string;
  upload_count?: number | null;
  published_count?: number | null;
}

export interface RawUploadRow {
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

export interface RawPendingSubmissionRow {
  id: number;
  caption: string;
  description: string;
  publisher_name: string;
  sdo_region: string;
  media_key: string;
  media_mime: string;
  media_size: number;
  original_filename: string;
  category_ids: string;
  upload_date: string;
  created_at: string;
}

export interface RawResolutionRow {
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
