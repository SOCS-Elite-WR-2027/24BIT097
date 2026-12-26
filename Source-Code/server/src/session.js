import crypto from 'node:crypto';
import { getDb } from './db.js';
import { config } from './config.js';

export const SESSION_COOKIE_NAME = 'cc_session';
const SHORT_SESSION_MS = 12 * 60 * 60 * 1000; // 12 hours
const REMEMBER_SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function parseCookies(cookieHeader = '') {
  const cookies = {};
  if (!cookieHeader) return cookies;

  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) {
      cookies[key] = decodeURIComponent(value);
    }
  }
  return cookies;
}

export function serializeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    neighbourhood: row.neighbourhood,
    role: row.role,
    photo: row.photo_data || null,
    bio: row.bio || '',
    experience: row.experience || '',
    skills: row.skills || '',
    availability: row.availability_text || '',
    verified: row.verified === 1,
    suspended: row.suspended === 1,
    privacyShareContact: row.privacy_share_contact === 1,
    consentContactAt: row.consent_contact_at || null,
    createdAt: row.created_at,
  };
}

export function createSession(userId, remember = false) {
  const db = getDb();
  const rawToken = generateToken(32);
  const tokenHash = hashToken(rawToken);
  const ttlMs = remember ? REMEMBER_SESSION_MS : SHORT_SESSION_MS;
  const expiresAt = Date.now() + ttlMs;

  db.prepare(
    `INSERT INTO sessions (user_id, token_hash, remember, expires_at)
     VALUES (?, ?, ?, ?)`
  ).run(userId, tokenHash, remember ? 1 : 0, expiresAt);

  return { rawToken, expiresAt, maxAgeSeconds: Math.floor(ttlMs / 1000) };
}

export function setSessionCookie(res, rawToken, remember, maxAgeSeconds) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (config.nodeEnv === 'production') {
    parts.push('Secure');
  }
  if (remember) {
    parts.push(`Max-Age=${maxAgeSeconds}`);
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function getSessionFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const db = getDb();
  const row = db
    .prepare(
      `SELECT s.id AS session_id, s.expires_at, s.remember,
              u.id, u.full_name, u.email, u.phone, u.neighbourhood, u.role,
              u.photo_data, u.bio, u.experience, u.skills, u.availability_text,
              u.verified, u.suspended, u.privacy_share_contact, u.consent_contact_at, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash);

  if (!row) return null;

  if (row.expires_at <= Date.now() || row.suspended === 1) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
    return null;
  }

  return {
    sessionId: row.session_id,
    remember: row.remember === 1,
    expiresAt: row.expires_at,
    user: serializeUser(row),
  };
}

export function deleteSessionByRequest(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return;

  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(rawToken));
}

export function deleteAllUserSessions(userId) {
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export function requireAuth(req, res, next) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return res.status(401).json({
      error: 'Please sign in to access this area.',
    });
  }
  req.auth = session;
  next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.auth) {
      return res.status(401).json({ error: 'Please sign in to continue.' });
    }
    if (!allowedRoles.includes(req.auth.user.role)) {
      return res.status(403).json({
        error: 'You do not have permission to access this protected area.',
      });
    }
    next();
  };
}
