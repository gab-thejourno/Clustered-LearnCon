import type { D1Database, PagesEnv } from './_types.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const dbSecretCache = new WeakMap<D1Database, string>();
let appConfigTableEnsured = false;

async function getSigningSecret(env: PagesEnv): Promise<string> {
  const configured = env.SESSION_SECRET?.trim();
  if (configured) return configured;

  const cached = dbSecretCache.get(env.DB);
  if (cached) return cached;

  if (!appConfigTableEnsured) {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS app_config (
        config_key TEXT PRIMARY KEY,
        config_value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    ).run();
    appConfigTableEnsured = true;
  }

  const existing = await env.DB.prepare(
    "SELECT config_value FROM app_config WHERE config_key = 'session_secret'"
  ).first<{ config_value: string }>();

  if (existing?.config_value) {
    dbSecretCache.set(env.DB, existing.config_value);
    return existing.config_value;
  }

  const generated = toHex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare(
    `INSERT OR IGNORE INTO app_config (config_key, config_value, updated_at)
     VALUES ('session_secret', ?, datetime('now'))`
  )
    .bind(generated)
    .run();

  const confirmed = await env.DB.prepare(
    "SELECT config_value FROM app_config WHERE config_key = 'session_secret'"
  ).first<{ config_value: string }>();

  const finalSecret = confirmed?.config_value || generated;
  dbSecretCache.set(env.DB, finalSecret);
  return finalSecret;
}

export function getAdminPasswordEnv(env: PagesEnv): string {
  return env.ADMIN_PASSWORD?.trim() || env.ADMIN_PASSCODE?.trim() || '';
}

function fromHex(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const iterations = 100000;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `pbkdf2$${iterations}$${toHex(salt)}$${toHex(new Uint8Array(bits))}`;
}

export async function verifyPasswordHash(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;

  const iterations = Number(parts[1]);
  const salt = fromHex(parts[2]);
  const expected = fromHex(parts[3]);
  if (!Number.isInteger(iterations) || iterations < 10000 || !salt || !expected) {
    return false;
  }

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    keyMaterial,
    expected.length * 8
  );
  return timingSafeEqualBytes(new Uint8Array(bits), expected);
}

export interface AuthRow {
  id: number;
  password_hash: string;
  token_version: number;
  is_initial_password: number;
  updated_at: string;
}

export async function getAuthRecord(db: D1Database): Promise<AuthRow> {
  const row = await db.prepare('SELECT * FROM admin_auth WHERE id = 1').first<AuthRow>();
  if (!row) {
    throw new Error('Administrator credential record missing. Ensure schema.sql has been applied.');
  }
  return row;
}

export async function verifyAdminPassword(
  env: PagesEnv,
  password: string
): Promise<{
  valid: boolean;
  tokenVersion: number;
  isInitialPassword: boolean;
}> {
  const record = await getAuthRecord(env.DB);
  const envPassword = getAdminPasswordEnv(env);

  if (envPassword) {
    const a = new Uint8Array(
      await crypto.subtle.digest('SHA-256', encoder.encode(password))
    );
    const b = new Uint8Array(
      await crypto.subtle.digest('SHA-256', encoder.encode(envPassword))
    );
    return {
      valid: timingSafeEqualBytes(a, b),
      tokenVersion: Number(record.token_version),
      isInitialPassword: false,
    };
  }

  const valid = await verifyPasswordHash(password, record.password_hash);
  return {
    valid,
    tokenVersion: Number(record.token_version),
    isInitialPassword: Number(record.is_initial_password) === 1,
  };
}

interface SessionPayload {
  role: 'secretariat';
  tv: number;
  iat: number;
  exp: number;
}

async function signHmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return new Uint8Array(sig);
}

export async function issueSessionToken(env: PagesEnv, tokenVersion: number): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    role: 'secretariat',
    tv: tokenVersion,
    iat: now,
    exp: now + 60 * 60 * 24,
  };
  const encoded = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const secret = await getSigningSecret(env);
  const sigBytes = await signHmac(secret, encoded);
  return `${encoded}.${toBase64Url(sigBytes)}`;
}

export async function verifySessionToken(
  env: PagesEnv,
  token: string
): Promise<SessionPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const providedSig = fromBase64Url(sig);
  if (!providedSig) return null;
  const secret = await getSigningSecret(env);
  const expectedSig = await signHmac(secret, encoded);
  if (!timingSafeEqualBytes(providedSig, expectedSig)) {
    return null;
  }

  try {
    const payloadBytes = fromBase64Url(encoded);
    if (!payloadBytes) return null;
    const parsed = JSON.parse(decoder.decode(payloadBytes)) as SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (parsed.role !== 'secretariat' || typeof parsed.exp !== 'number' || parsed.exp < now) {
      return null;
    }
    const authRecord = await getAuthRecord(env.DB);
    if (parsed.tv !== Number(authRecord.token_version)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function authenticateRequest(
  request: Request,
  env: PagesEnv
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const header = request.headers.get('authorization');
  if (!header || !header.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Authentication required' };
  }
  const token = header.slice(7).trim();
  const payload = await verifySessionToken(env, token);
  if (!payload) {
    return { ok: false, status: 401, error: 'Invalid or expired session' };
  }
  return { ok: true };
}

const loginAttempts = new Map<string, number[]>();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 12;

export function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const recent = (loginAttempts.get(ip) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (recent.length >= MAX_LOGIN_ATTEMPTS) {
    loginAttempts.set(ip, recent);
    return false;
  }
  recent.push(now);
  loginAttempts.set(ip, recent);
  return true;
}

export function clearLoginRateLimit(ip: string): void {
  loginAttempts.delete(ip);
}
