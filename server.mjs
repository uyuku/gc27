import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import http from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { classifyEmailDomain, createMailer } from './server/mailer.mjs';

const ROOT_DIR = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = resolve(ROOT_DIR, 'dist');
const PUBLIC_DIR = resolve(ROOT_DIR, 'public');
const ASSETS_DIR = resolve(ROOT_DIR, 'assets');
const DIST_INDEX = resolve(DIST_DIR, 'index.html');

const SESSION_COOKIE = 'gc27_sid';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const MAX_BODY_BYTES = 64 * 1024;

const ALLOWED_TRACKS = new Set([
  '01 · Green Chemistry',
  '02 · Green Manufacturing & Engineering',
  '03 · Biomass & Wastes as Resources',
  '04 · Alternative Energy',
  '05 · Life-Cycle Assessment',
  '06 · Education & Policies',
  '07 · Green Economy',
]);

const ALLOWED_FORMATS = new Set([
  'Oral Presentation',
  'Poster Presentation',
  'Flash Talk',
]);

const ALLOWED_REG_CATEGORIES = new Set([
  'Hacettepe University Member',
  'Academic / Faculty',
  'Student / PhD',
  'Industry',
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function hashPassword(password) {
  const normalized = password.normalize('NFKC');
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(normalized, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  const parts = String(stored || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(password.normalize('NFKC'), salt, 64);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function constantEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function parseCookies(header) {
  const cookies = Object.create(null);
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function jsonResponse(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(payload);
}

async function readJsonBody(req) {
  let bytes = 0;
  const chunks = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > MAX_BODY_BYTES) {
      const err = new Error('Payload too large');
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Invalid JSON payload');
    err.status = 400;
    throw err;
  }
}

function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function cleanText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function wordCount(text) {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function createDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      affiliation TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_hacettepe INTEGER NOT NULL DEFAULT 0,
      hacettepe_role TEXT NOT NULL DEFAULT '',
      email_verified INTEGER NOT NULL DEFAULT 0,
      two_factor_enabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_verifications (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS login_challenges (
      challenge_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS abstracts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reference_code TEXT NOT NULL UNIQUE,
      track TEXT NOT NULL,
      presentation_format TEXT NOT NULL,
      title TEXT NOT NULL,
      authors TEXT NOT NULL,
      affiliation TEXT NOT NULL,
      keywords TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'submitted',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS registrations (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'registered',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const userCols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
  if (!userCols.has('is_hacettepe')) db.exec("ALTER TABLE users ADD COLUMN is_hacettepe INTEGER NOT NULL DEFAULT 0");
  if (!userCols.has('hacettepe_role')) db.exec("ALTER TABLE users ADD COLUMN hacettepe_role TEXT NOT NULL DEFAULT ''");
  if (!userCols.has('email_verified')) db.exec("ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0");
  if (!userCols.has('two_factor_enabled')) db.exec("ALTER TABLE users ADD COLUMN two_factor_enabled INTEGER NOT NULL DEFAULT 0");

  return db;
}

function formatUser(row) {
  return {
    id: row.user_id ?? row.id,
    fullName: row.full_name,
    email: row.email,
    affiliation: row.affiliation,
    isHacettepe: Boolean(row.is_hacettepe),
    hacettepeRole: row.hacettepe_role || '',
    emailVerified: Boolean(row.email_verified),
    twoFactorEnabled: Boolean(row.two_factor_enabled),
    createdAt: row.created_at,
  };
}

export function createApp({ dbPath = resolve(ROOT_DIR, 'data/gc27.db'), enableRateLimit = true, mailerConfig } = {}) {
  const db = createDatabase(dbPath);
  const mailer = createMailer(mailerConfig);
  const authAttempts = new Map();

  const stmts = {
    insertUser: db.prepare(`
      INSERT INTO users (full_name, email, affiliation, password_hash, is_hacettepe, hacettepe_role, email_verified, two_factor_enabled)
      VALUES (?, ?, ?, ?, ?, ?, 0, 0)
    `),
    userByEmail: db.prepare(`
      SELECT id, full_name, email, affiliation, password_hash, is_hacettepe, hacettepe_role, email_verified, two_factor_enabled, created_at
      FROM users WHERE email = ?
    `),
    userById: db.prepare(`
      SELECT id, full_name, email, affiliation, is_hacettepe, hacettepe_role, email_verified, two_factor_enabled, created_at
      FROM users WHERE id = ?
    `),
    setEmailVerified: db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?'),
    setTwoFactorEnabled: db.prepare('UPDATE users SET two_factor_enabled = ? WHERE id = ?'),
    upsertVerification: db.prepare(`
      INSERT INTO email_verifications (user_id, email, code_hash, attempts, expires_at)
      VALUES (?, ?, ?, 0, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        email = excluded.email,
        code_hash = excluded.code_hash,
        attempts = 0,
        expires_at = excluded.expires_at,
        created_at = datetime('now')
    `),
    getVerification: db.prepare('SELECT user_id, email, code_hash, attempts, expires_at FROM email_verifications WHERE user_id = ?'),
    incVerificationAttempt: db.prepare('UPDATE email_verifications SET attempts = attempts + 1 WHERE user_id = ?'),
    deleteVerification: db.prepare('DELETE FROM email_verifications WHERE user_id = ?'),
    insertChallenge: db.prepare('INSERT INTO login_challenges (challenge_hash, user_id, code_hash, attempts, expires_at) VALUES (?, ?, ?, 0, ?)'),
    getChallenge: db.prepare('SELECT challenge_hash, user_id, code_hash, attempts, expires_at FROM login_challenges WHERE challenge_hash = ?'),
    incChallengeAttempt: db.prepare('UPDATE login_challenges SET attempts = attempts + 1 WHERE challenge_hash = ?'),
    deleteChallenge: db.prepare('DELETE FROM login_challenges WHERE challenge_hash = ?'),
    purgeExpiredChallenges: db.prepare('DELETE FROM login_challenges WHERE expires_at < ?'),
    insertSession: db.prepare('INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)'),
    findSession: db.prepare(`
      SELECT s.token_hash, s.csrf_token, s.expires_at,
             u.id AS user_id, u.full_name, u.email, u.affiliation, u.is_hacettepe, u.hacettepe_role, u.email_verified, u.two_factor_enabled, u.created_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `),
    deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    purgeExpiredSessions: db.prepare('DELETE FROM sessions WHERE expires_at < ?'),
    listAbstracts: db.prepare(`
      SELECT id, reference_code, track, presentation_format, title, authors, affiliation, keywords, body, status, created_at
      FROM abstracts
      WHERE user_id = ?
      ORDER BY id DESC
    `),
    insertAbstract: db.prepare(`
      INSERT INTO abstracts (user_id, reference_code, track, presentation_format, title, authors, affiliation, keywords, body)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `),
    deleteAbstract: db.prepare('DELETE FROM abstracts WHERE id = ? AND user_id = ?'),
    getRegistration: db.prepare('SELECT category, notes, status, updated_at FROM registrations WHERE user_id = ?'),
    upsertRegistration: db.prepare(`
      INSERT INTO registrations (user_id, category, notes, status, updated_at)
      VALUES (?, ?, ?, 'registered', datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET
        category = excluded.category,
        notes = excluded.notes,
        updated_at = datetime('now')
    `),
  };

  function checkRateLimit(req) {
    if (!enableRateLimit) return true;
    const ip = req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const timestamps = (authAttempts.get(ip) || []).filter((t) => now - t < windowMs);
    if (timestamps.length >= 25) return false;
    timestamps.push(now);
    authAttempts.set(ip, timestamps);
    return true;
  }

  function makeCookie(token, maxAgeSec, req) {
    const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
  }

  function createSession(userId, req) {
    stmts.purgeExpiredSessions.run(Date.now());
    const token = randomBytes(32).toString('base64url');
    const csrfToken = randomBytes(24).toString('base64url');
    const expiresAt = Date.now() + SESSION_TTL_MS;
    stmts.insertSession.run(hashToken(token), userId, csrfToken, expiresAt);
    return {
      csrfToken,
      cookie: makeCookie(token, Math.floor(SESSION_TTL_MS / 1000), req),
    };
  }

  function getAuth(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE];
    if (!token) return null;
    const row = stmts.findSession.get(hashToken(token));
    if (!row) return null;
    if (row.expires_at < Date.now()) {
      stmts.deleteSession.run(row.token_hash);
      return null;
    }
    return {
      tokenHash: row.token_hash,
      csrfToken: row.csrf_token,
      user: formatUser(row),
    };
  }

  async function issueVerificationCode(user) {
    const code = String(randomInt(100000, 1000000));
    const codeHash = hashToken(`verify:${user.id}:${code}`);
    const expiresAt = Date.now() + 15 * 60 * 1000;
    stmts.upsertVerification.run(user.id, user.email, codeHash, expiresAt);
    const delivery = await mailer.sendVerificationCode({
      to: user.email,
      fullName: user.fullName,
      code,
      purpose: 'verify',
    });
    return {
      sent: true,
      email: user.email,
      expiresInSeconds: 900,
      mailerMode: mailer.mode,
      ...(delivery.previewCode ? { devPreviewCode: delivery.previewCode } : {}),
    };
  }

  async function issueLoginChallenge(user) {
    stmts.purgeExpiredChallenges.run(Date.now());
    const challengeToken = randomBytes(24).toString('base64url');
    const code = String(randomInt(100000, 1000000));
    const codeHash = hashToken(`2fa:${user.id}:${code}`);
    const expiresAt = Date.now() + 10 * 60 * 1000;
    stmts.insertChallenge.run(hashToken(challengeToken), user.id, codeHash, expiresAt);
    const delivery = await mailer.sendVerificationCode({
      to: user.email,
      fullName: user.fullName,
      code,
      purpose: 'login-2fa',
    });
    return {
      requires2FA: true,
      challengeToken,
      email: user.email,
      expiresInSeconds: 600,
      mailerMode: mailer.mode,
      ...(delivery.previewCode ? { devPreviewCode: delivery.previewCode } : {}),
    };
  }

  function verifyCodeRecord({ record, code, candidateHash, onExpired, onTooMany, onMismatch }) {
    if (!/^\d{6}$/.test(code)) {
      return { ok: false, status: 400, error: 'Enter the 6-digit numeric verification code.' };
    }
    if (!record) {
      return { ok: false, status: 400, error: 'No active code found. Please request a new code.' };
    }
    if (record.expires_at < Date.now()) {
      onExpired();
      return { ok: false, status: 400, error: 'Verification code expired. Please request a new code.' };
    }
    if (record.attempts >= 5) {
      onTooMany();
      return { ok: false, status: 429, error: 'Too many incorrect attempts. Please request a new code.' };
    }
    if (!constantEqual(candidateHash, record.code_hash)) {
      onMismatch();
      return { ok: false, status: 400, error: 'Incorrect verification code.' };
    }
    return { ok: true };
  }

  function formatPortalState(auth) {
    const abstracts = stmts.listAbstracts.all(auth.user.id).map((r) => ({
      id: r.id,
      referenceCode: r.reference_code,
      track: r.track,
      presentationFormat: r.presentation_format,
      title: r.title,
      authors: r.authors,
      affiliation: r.affiliation,
      keywords: r.keywords,
      body: r.body,
      status: r.status,
      createdAt: r.created_at,
    }));
    const regRow = stmts.getRegistration.get(auth.user.id);
    return {
      authenticated: true,
      csrfToken: auth.csrfToken,
      mailerMode: mailer.mode,
      user: auth.user,
      registration: regRow ? {
        category: regRow.category,
        notes: regRow.notes,
        status: regRow.status,
        updatedAt: regRow.updated_at,
      } : null,
      abstracts,
    };
  }

  function verifyCsrf(req, auth) {
    const headerToken = req.headers['x-csrf-token'];
    return typeof headerToken === 'string' && constantEqual(headerToken, auth.csrfToken);
  }

  async function handleRequest(req, res) {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = req.method || 'GET';

    if (pathname.startsWith('/api/')) {
      try {
        if (method === 'GET' && pathname === '/api/health') {
          return jsonResponse(res, 200, { ok: true });
        }

        if (method === 'GET' && pathname === '/api/auth/me') {
          const auth = getAuth(req);
          if (!auth) {
            return jsonResponse(res, 200, { authenticated: false, user: null, registration: null, abstracts: [] });
          }
          return jsonResponse(res, 200, formatPortalState(auth));
        }

        if (method === 'POST' && pathname === '/api/auth/register') {
          if (!checkRateLimit(req)) return jsonResponse(res, 429, { error: 'Too many requests. Please wait a few minutes.' });
          const body = await readJsonBody(req);
          const fullName = cleanText(body.fullName, 120);
          const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
          const domainInfo = classifyEmailDomain(email);
          let affiliation = cleanText(body.affiliation, 180);
          if (domainInfo.isHacettepe && affiliation.length < 2) {
            affiliation = 'Hacettepe University';
          }
          const password = typeof body.password === 'string' ? body.password : '';

          if (!fullName || fullName.length < 2) {
            return jsonResponse(res, 400, { error: 'Please enter your full name.' });
          }
          if (!isValidEmail(email)) {
            return jsonResponse(res, 400, { error: 'Please enter a valid email address.' });
          }
          if (!affiliation || affiliation.length < 2) {
            return jsonResponse(res, 400, { error: 'Please enter your university or institution.' });
          }
          if (password.length < 8 || password.length > 128) {
            return jsonResponse(res, 400, { error: 'Password must be between 8 and 128 characters.' });
          }

          const existing = stmts.userByEmail.get(email);
          if (existing) {
            return jsonResponse(res, 409, { error: 'An account with this email already exists.' });
          }

          const info = stmts.insertUser.run(
            fullName,
            email,
            affiliation,
            hashPassword(password),
            domainInfo.isHacettepe ? 1 : 0,
            domainInfo.role,
          );
          const user = formatUser(stmts.userById.get(info.lastInsertRowid));
          const session = createSession(user.id, req);
          const auth = { tokenHash: '', csrfToken: session.csrfToken, user };
          const verification = await issueVerificationCode(user);
          return jsonResponse(
            res,
            201,
            { ...formatPortalState(auth), verification },
            { 'Set-Cookie': session.cookie },
          );
        }

        if (method === 'POST' && pathname === '/api/auth/login') {
          if (!checkRateLimit(req)) return jsonResponse(res, 429, { error: 'Too many attempts. Please wait a few minutes.' });
          const body = await readJsonBody(req);
          const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
          const password = typeof body.password === 'string' ? body.password : '';

          if (!isValidEmail(email) || !password) {
            return jsonResponse(res, 400, { error: 'Please enter both your email address and password.' });
          }
          const userRow = stmts.userByEmail.get(email);
          if (!userRow || !verifyPassword(password, userRow.password_hash)) {
            return jsonResponse(res, 401, { error: 'Invalid email or password.' });
          }

          const user = formatUser(userRow);
          if (user.twoFactorEnabled) {
            const challenge = await issueLoginChallenge(user);
            return jsonResponse(res, 200, challenge);
          }

          const session = createSession(user.id, req);
          const auth = { tokenHash: '', csrfToken: session.csrfToken, user };
          return jsonResponse(res, 200, formatPortalState(auth), { 'Set-Cookie': session.cookie });
        }

        if (method === 'POST' && pathname === '/api/auth/login/2fa') {
          if (!checkRateLimit(req)) return jsonResponse(res, 429, { error: 'Too many attempts. Please wait a few minutes.' });
          const body = await readJsonBody(req);
          const challengeToken = typeof body.challengeToken === 'string' ? body.challengeToken.trim() : '';
          const code = typeof body.code === 'string' ? body.code.trim() : '';

          if (!challengeToken || challengeToken.length < 16) {
            return jsonResponse(res, 400, { error: 'Invalid sign-in challenge. Please sign in again.' });
          }

          const challengeHash = hashToken(challengeToken);
          const record = stmts.getChallenge.get(challengeHash);
          const check = verifyCodeRecord({
            record,
            code,
            candidateHash: record ? hashToken(`2fa:${record.user_id}:${code}`) : '',
            onExpired: () => stmts.deleteChallenge.run(challengeHash),
            onTooMany: () => stmts.deleteChallenge.run(challengeHash),
            onMismatch: () => stmts.incChallengeAttempt.run(challengeHash),
          });
          if (!check.ok) {
            return jsonResponse(res, check.status, { error: check.error });
          }

          stmts.deleteChallenge.run(challengeHash);
          const userRow = stmts.userById.get(record.user_id);
          if (!userRow) {
            return jsonResponse(res, 401, { error: 'Account no longer exists.' });
          }
          const session = createSession(userRow.id, req);
          const auth = { tokenHash: '', csrfToken: session.csrfToken, user: formatUser(userRow) };
          return jsonResponse(res, 200, formatPortalState(auth), { 'Set-Cookie': session.cookie });
        }

        if (method === 'POST' && pathname === '/api/auth/2fa/toggle') {
          const auth = getAuth(req);
          if (!auth) return jsonResponse(res, 401, { error: 'Please sign in first.' });
          if (!verifyCsrf(req, auth)) return jsonResponse(res, 403, { error: 'Invalid session token.' });

          const body = await readJsonBody(req);
          const enabled = Boolean(body.enabled);
          if (enabled && !auth.user.emailVerified) {
            return jsonResponse(res, 400, { error: 'Verify your email address first before enabling 2-step sign-in verification.' });
          }

          stmts.setTwoFactorEnabled.run(enabled ? 1 : 0, auth.user.id);
          auth.user = { ...auth.user, twoFactorEnabled: enabled };
          return jsonResponse(res, 200, { twoFactorEnabled: enabled, portal: formatPortalState(auth) });
        }

        if (method === 'POST' && pathname === '/api/auth/verify-email/send') {
          const auth = getAuth(req);
          if (!auth) return jsonResponse(res, 401, { error: 'Please sign in first.' });
          if (!verifyCsrf(req, auth)) return jsonResponse(res, 403, { error: 'Invalid session token.' });
          if (!checkRateLimit(req)) return jsonResponse(res, 429, { error: 'Too many requests. Please wait a few minutes.' });
          if (auth.user.emailVerified) {
            return jsonResponse(res, 200, { alreadyVerified: true, portal: formatPortalState(auth) });
          }
          const verification = await issueVerificationCode(auth.user);
          return jsonResponse(res, 200, verification);
        }

        if (method === 'POST' && pathname === '/api/auth/verify-email/confirm') {
          const auth = getAuth(req);
          if (!auth) return jsonResponse(res, 401, { error: 'Please sign in first.' });
          if (!verifyCsrf(req, auth)) return jsonResponse(res, 403, { error: 'Invalid session token.' });
          if (!checkRateLimit(req)) return jsonResponse(res, 429, { error: 'Too many requests. Please wait a few minutes.' });
          if (auth.user.emailVerified) {
            return jsonResponse(res, 200, { verified: true, portal: formatPortalState(auth) });
          }

          const body = await readJsonBody(req);
          const code = typeof body.code === 'string' ? body.code.trim() : '';
          const record = stmts.getVerification.get(auth.user.id);
          const check = verifyCodeRecord({
            record,
            code,
            candidateHash: hashToken(`verify:${auth.user.id}:${code}`),
            onExpired: () => stmts.deleteVerification.run(auth.user.id),
            onTooMany: () => stmts.deleteVerification.run(auth.user.id),
            onMismatch: () => stmts.incVerificationAttempt.run(auth.user.id),
          });
          if (!check.ok) {
            return jsonResponse(res, check.status, { error: check.error });
          }

          stmts.setEmailVerified.run(auth.user.id);
          stmts.deleteVerification.run(auth.user.id);
          auth.user = { ...auth.user, emailVerified: true };
          return jsonResponse(res, 200, { verified: true, portal: formatPortalState(auth) });
        }

        if (method === 'POST' && pathname === '/api/auth/logout') {
          const auth = getAuth(req);
          if (auth) {
            if (!verifyCsrf(req, auth)) return jsonResponse(res, 403, { error: 'Invalid session token.' });
            stmts.deleteSession.run(auth.tokenHash);
          }
          return jsonResponse(res, 200, { authenticated: false }, { 'Set-Cookie': makeCookie('', 0, req) });
        }

        if (method === 'GET' && pathname === '/api/abstracts') {
          const auth = getAuth(req);
          if (!auth) return jsonResponse(res, 401, { error: 'Please sign in first.' });
          return jsonResponse(res, 200, { abstracts: formatPortalState(auth).abstracts });
        }

        if (method === 'POST' && pathname === '/api/abstracts') {
          const auth = getAuth(req);
          if (!auth) return jsonResponse(res, 401, { error: 'Please sign in to submit an abstract.' });
          if (!verifyCsrf(req, auth)) return jsonResponse(res, 403, { error: 'Invalid session token. Please refresh and try again.' });
          if (!auth.user.emailVerified) {
            return jsonResponse(res, 403, { error: 'Please verify your email address in your Account Portal before submitting an abstract.' });
          }

          const body = await readJsonBody(req);
          const track = cleanText(body.track, 80);
          const presentationFormat = cleanText(body.presentationFormat, 60);
          const title = cleanText(body.title, 240);
          const authors = cleanText(body.authors, 300);
          const affiliation = cleanText(body.affiliation, 240);
          const keywords = cleanText(body.keywords, 200);
          const abstractText = typeof body.body === 'string' ? body.body.trim().slice(0, 6000) : '';

          if (!ALLOWED_TRACKS.has(track)) return jsonResponse(res, 400, { error: 'Please choose a valid track.' });
          if (!ALLOWED_FORMATS.has(presentationFormat)) return jsonResponse(res, 400, { error: 'Please choose Oral, Poster, or Flash Talk.' });
          if (title.length < 5) return jsonResponse(res, 400, { error: 'Abstract title must be at least 5 characters.' });
          if (authors.length < 2) return jsonResponse(res, 400, { error: 'Please list the author(s).' });
          if (affiliation.length < 2) return jsonResponse(res, 400, { error: 'Please include the affiliation.' });

          const words = wordCount(abstractText);
          if (words < 10) return jsonResponse(res, 400, { error: 'Abstract text must be at least 10 words.' });
          if (words > 300) return jsonResponse(res, 400, { error: 'Abstract text exceeds the 300-word limit.' });

          const refCode = `GC27-${randomBytes(3).toString('hex').toUpperCase()}`;
          stmts.insertAbstract.run(auth.user.id, refCode, track, presentationFormat, title, authors, affiliation, keywords, abstractText);
          return jsonResponse(res, 201, { referenceCode: refCode, portal: formatPortalState(auth) });
        }

        if (method === 'DELETE' && pathname.startsWith('/api/abstracts/')) {
          const auth = getAuth(req);
          if (!auth) return jsonResponse(res, 401, { error: 'Please sign in first.' });
          if (!verifyCsrf(req, auth)) return jsonResponse(res, 403, { error: 'Invalid session token.' });

          const id = Number(pathname.slice('/api/abstracts/'.length));
          if (!Number.isInteger(id) || id <= 0) return jsonResponse(res, 400, { error: 'Invalid abstract ID.' });
          const info = stmts.deleteAbstract.run(id, auth.user.id);
          if (info.changes === 0) return jsonResponse(res, 404, { error: 'Abstract not found.' });
          return jsonResponse(res, 200, { portal: formatPortalState(auth) });
        }

        if (method === 'POST' && pathname === '/api/registration') {
          const auth = getAuth(req);
          if (!auth) return jsonResponse(res, 401, { error: 'Please sign in first.' });
          if (!verifyCsrf(req, auth)) return jsonResponse(res, 403, { error: 'Invalid session token.' });

          const body = await readJsonBody(req);
          const category = cleanText(body.category, 60);
          const notes = cleanText(body.notes, 300);
          if (!ALLOWED_REG_CATEGORIES.has(category)) {
            return jsonResponse(res, 400, { error: 'Please select a valid registration category.' });
          }
          if (category === 'Hacettepe University Member' && !(auth.user.isHacettepe && auth.user.emailVerified)) {
            return jsonResponse(res, 403, {
              error: 'Hacettepe University Member category requires a verified @hacettepe.edu.tr or @ogrenci.hacettepe.edu.tr email.',
            });
          }
          stmts.upsertRegistration.run(auth.user.id, category, notes);
          return jsonResponse(res, 200, { portal: formatPortalState(auth) });
        }

        return jsonResponse(res, 404, { error: 'Endpoint not found.' });
      } catch (err) {
        const status = err.status || 500;
        const message = status >= 500 ? 'Internal server error.' : err.message;
        return jsonResponse(res, status, { error: message });
      }
    }

    // Serve built Vite bundle (dist/) and safe static assets only
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Method Not Allowed');
    }

    async function findExistingStaticAsset(relPath) {
      const roots = [
        { base: DIST_DIR, prefix: `${DIST_DIR}/assets/` },
        { base: PUBLIC_DIR, prefix: `${PUBLIC_DIR}/assets/` },
        { base: ROOT_DIR, prefix: `${ASSETS_DIR}/` },
      ];
      for (const { base, prefix } of roots) {
        const candidate = resolve(base, relPath);
        if (!candidate.startsWith(prefix)) continue;
        try {
          const st = await stat(candidate);
          if (st.isFile()) return { filePath: candidate, fileStat: st };
        } catch {}
      }
      return null;
    }

    if (pathname === '/favicon.ico') {
      res.writeHead(204, { 'Cache-Control': 'public, max-age=86400' });
      return res.end();
    }

    let resolved = null;
    if (pathname === '/' || pathname === '/index.html') {
      try {
        const st = await stat(DIST_INDEX);
        if (st.isFile()) resolved = { filePath: DIST_INDEX, fileStat: st };
      } catch {}
    } else if (pathname === '/favicon.svg') {
      for (const base of [DIST_DIR, PUBLIC_DIR]) {
        const candidate = resolve(base, 'favicon.svg');
        try {
          const st = await stat(candidate);
          if (st.isFile()) { resolved = { filePath: candidate, fileStat: st }; break; }
        } catch {}
      }
    } else if (pathname.startsWith('/assets/')) {
      try {
        const rel = decodeURIComponent(pathname.slice(1));
        resolved = await findExistingStaticAsset(rel);
      } catch {
        resolved = null;
      }
    }

    if (!resolved) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not Found');
    }

    try {
      const { filePath, fileStat } = resolved;
      const ext = extname(filePath).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      const content = method === 'HEAD' ? undefined : await readFile(filePath);
      const cacheControl = ext === '.html' ? 'no-cache' : 'public, max-age=3600';
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': fileStat.size,
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
      });
      return res.end(content);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Internal Server Error');
    }
  }

  const server = http.createServer(handleRequest);
  return {
    server,
    db,
    close() {
      db.close();
      return new Promise((resolveClose) => server.close(() => resolveClose()));
    },
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const app = createApp();
  app.server.listen(port, host, () => {
    console.log(`GC27 server listening on http://${host}:${port}`);
  });
}
