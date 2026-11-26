import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.SESSION_SECRET?.trim() || EPHEMERAL_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface AuthRow {
  id: number;
  password_hash: string;
  token_version: number;
  is_initial_password: number;
  updated_at: string;
}

export function getAuthRecord(): AuthRow {
  const row = db.prepare('SELECT * FROM admin_auth WHERE id = 1').get() as AuthRow | undefined;
  if (!row) {
    throw new Error('Administrator credential record missing');
  }
  return row;
}

export function verifyAdminPassword(password: string): {
  valid: boolean;
  tokenVersion: number;
  isInitialPassword: boolean;
} {
  const record = getAuthRecord();
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();

  if (envPasscode) {
    const a = Buffer.from(password, 'utf8');
    const b = Buffer.from(envPasscode, 'utf8');
    const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    return {
      valid,
      tokenVersion: record.token_version,
      isInitialPassword: false,
    };
  }

  const valid = verifyPasswordHash(password, record.password_hash);
  return {
    valid,
    tokenVersion: record.token_version,
    isInitialPassword: record.is_initial_password === 1,
  };
}

interface SessionPayload {
  role: 'secretariat';
  tv: number;
  iat: number;
  exp: number;
}

export function issueSessionToken(tokenVersion: number): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    role: 'secretariat',
    tv: tokenVersion,
    iat: now,
    exp: now + 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (parsed.role !== 'secretariat' || typeof parsed.exp !== 'number' || parsed.exp < now) {
      return null;
    }
    const authRecord = getAuthRecord();
    if (parsed.tv !== authRecord.token_version) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }
  next();
}

// In-memory sliding window rate limiter for login endpoint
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
