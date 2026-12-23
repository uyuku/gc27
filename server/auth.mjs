import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { classifyEmailDomain } from '../src/data/rules.js';
import { isUniqueViolation, transaction } from './db.mjs';
import { HttpError, constantEqual, parseCookies, readJson, sendJson } from './http.mjs';
import * as check from './validation.mjs';

const scryptAsync = promisify(scrypt);

const SESSION_COOKIE = 'gc27_sid';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const VERIFY_TTL_MS = 15 * 60 * 1000;
const LOGIN_TTL_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const newCode = () => String(randomInt(100_000, 1_000_000));

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scryptAsync(password.normalize('NFKC'), salt, 64);
  return `${salt}:${derived.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [salt, hashHex] = String(stored || '').split(':');
  const actual = await scryptAsync(password.normalize('NFKC'), salt || 'none', 64);
  const expected = Buffer.from(hashHex || '', 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function formatUser(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    affiliation: row.affiliation,
    isHacettepe: Boolean(row.is_hacettepe),
    hacettepeRole: row.hacettepe_role || '',
    emailVerified: Boolean(row.email_verified),
    twoFactorEnabled: true,
    isAdmin: row.role === 'admin' && Boolean(row.email_verified),
    createdAt: row.created_at,
  };
}

export function createAuth({ db, mailer, config, limit, now, log, portalState }) {
  const sql = {
    insertUser: db.prepare(`
      INSERT INTO users (full_name, email, affiliation, password_hash, is_hacettepe, hacettepe_role, two_factor_enabled)
      VALUES (?, ?, ?, ?, ?, ?, 1)`),
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    userById: db.prepare('SELECT * FROM users WHERE id = ?'),
    markVerified: db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?'),
    promote: db.prepare("UPDATE users SET role = 'admin' WHERE id = ? AND email_verified = 1 AND role <> 'admin'"),
    setPassword: db.prepare('UPDATE users SET password_hash = ? WHERE id = ?'),
    saveVerification: db.prepare(`
      INSERT INTO email_verifications (user_id, email, code_hash, attempts, expires_at) VALUES (?, ?, ?, 0, ?)
      ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, code_hash = excluded.code_hash, attempts = 0, expires_at = excluded.expires_at`),
    verification: db.prepare('SELECT * FROM email_verifications WHERE user_id = ?'),
    missVerification: db.prepare('UPDATE email_verifications SET attempts = attempts + 1 WHERE user_id = ?'),
    dropVerification: db.prepare('DELETE FROM email_verifications WHERE user_id = ?'),
    saveReset: db.prepare(`
      INSERT INTO password_resets (user_id, code_hash, attempts, expires_at) VALUES (?, ?, 0, ?)
      ON CONFLICT(user_id) DO UPDATE SET code_hash = excluded.code_hash, attempts = 0, expires_at = excluded.expires_at`),
    reset: db.prepare('SELECT * FROM password_resets WHERE user_id = ?'),
    missReset: db.prepare('UPDATE password_resets SET attempts = attempts + 1 WHERE user_id = ?'),
    dropReset: db.prepare('DELETE FROM password_resets WHERE user_id = ?'),
    insertChallenge: db.prepare('INSERT INTO login_challenges (challenge_hash, user_id, code_hash, expires_at) VALUES (?, ?, ?, ?)'),
    challenge: db.prepare('SELECT * FROM login_challenges WHERE challenge_hash = ?'),
    missChallenge: db.prepare('UPDATE login_challenges SET attempts = attempts + 1 WHERE challenge_hash = ?'),
    dropChallenge: db.prepare('DELETE FROM login_challenges WHERE challenge_hash = ?'),
    dropUserChallenges: db.prepare('DELETE FROM login_challenges WHERE user_id = ?'),
    purgeChallenges: db.prepare('DELETE FROM login_challenges WHERE expires_at < ?'),
    insertSession: db.prepare('INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)'),
    session: db.prepare(`
      SELECT s.token_hash, s.csrf_token, u.* FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?`),
    dropSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    dropUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
    purgeSessions: db.prepare('DELETE FROM sessions WHERE expires_at < ?'),
  };

  const adminEmails = new Set(config.adminEmails);
  /** Addresses in GC27_ADMIN_EMAILS become organizers, but only after proving they own the mailbox. */
  function promoteIfListed(row) {
    if (adminEmails.has(row.email) && sql.promote.run(row.id).changes) log(`Organizer access granted to ${row.email}`);
  }
  for (const email of adminEmails) {
    const row = sql.userByEmail.get(email);
    if (row) promoteIfListed(row);
  }

  function cookie(token, maxAge, req) {
    const secure = config.publicUrl.startsWith('https:')
      || (config.trustProxy > 0 && req.headers['x-forwarded-proto'] === 'https');
    return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
  }

  function startSession(row, req) {
    sql.purgeSessions.run(now());
    const token = randomBytes(32).toString('base64url');
    const csrfToken = randomBytes(24).toString('base64url');
    sql.insertSession.run(sha256(token), row.id, csrfToken, now() + SESSION_TTL_MS);
    return {
      auth: { tokenHash: sha256(token), csrfToken, user: formatUser(row) },
      headers: { 'Set-Cookie': cookie(token, SESSION_TTL_MS / 1000, req) },
    };
  }

  function currentSession(req) {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (!token) return null;
    const row = sql.session.get(sha256(token), now());
    return row ? { tokenHash: row.token_hash, csrfToken: row.csrf_token, user: formatUser(row) } : null;
  }

  /** Signed in, and for anything that changes data also holding this session's CSRF token. */
  function requireUser(req, { verified = false } = {}) {
    const auth = currentSession(req);
    if (!auth) throw new HttpError(401, 'Please sign in first.');
    if (req.method !== 'GET' && !constantEqual(req.headers['x-csrf-token'], auth.csrfToken)) {
      throw new HttpError(403, 'Invalid session token. Please refresh the page and try again.');
    }
    if (verified && !auth.user.emailVerified) {
      throw new HttpError(403, 'Please verify your email address in your account first.');
    }
    return auth;
  }

  function requireAdmin(req) {
    const auth = requireUser(req);
    if (!auth.user.isAdmin) throw new HttpError(403, 'This area is for conference organizers.');
    return auth;
  }

  async function deliverCode(row, code, purpose) {
    try {
      const { previewCode } = await mailer.sendCode({ to: row.email, fullName: row.full_name, code, purpose });
      return previewCode ? { sent: true, devPreviewCode: previewCode } : { sent: true };
    } catch (err) {
      log(`Could not send the ${purpose} code to ${row.email}: ${err.message}`);
      return { sent: false };
    }
  }

  async function issueVerification(row) {
    const code = newCode();
    sql.saveVerification.run(row.id, row.email, sha256(`verify:${row.id}:${code}`), now() + VERIFY_TTL_MS);
    return {
      email: row.email,
      expiresInSeconds: VERIFY_TTL_MS / 1000,
      mailerMode: mailer.mode,
      ...(await deliverCode(row, code, 'verify')),
    };
  }

  /** Shared by e-mail verification, sign-in and password reset. Throws unless the code is right. */
  function assertCode({ record, code, prefix, miss, drop }) {
    if (!/^\d{6}$/.test(code)) throw new HttpError(400, 'Enter the 6-digit numeric verification code.');
    if (!record) throw new HttpError(400, 'No active code found. Please request a new code.');
    if (record.expires_at < now()) {
      drop();
      throw new HttpError(400, 'Verification code expired. Please request a new code.');
    }
    if (record.attempts >= MAX_CODE_ATTEMPTS) {
      drop();
      throw new HttpError(429, 'Too many incorrect attempts. Please request a new code.');
    }
    if (!constantEqual(sha256(`${prefix}:${record.user_id}:${code}`), record.code_hash)) {
      miss();
      throw new HttpError(400, 'Incorrect verification code.');
    }
  }

  const text = (value) => (typeof value === 'string' ? value.trim() : '');

  const routes = {
    'GET /api/auth/me': (req, res) => {
      const auth = currentSession(req);
      sendJson(res, 200, auth ? portalState(auth) : { authenticated: false, user: null, registration: null, abstracts: [] });
    },

    'POST /api/auth/register': async (req, res, { ip }) => {
      // Whole departments share one address behind a campus network, so per-address limits are generous.
      limit('register', ip, 60, 15);
      const body = await readJson(req);
      const email = check.email(body.email);
      const domain = classifyEmailDomain(email);
      const { fullName, affiliation } = check.account(body, domain.isHacettepe);
      const password = check.password(body.password);
      const taken = () => new HttpError(409, 'An account with this email already exists. Sign in, or reset the password.');
      if (sql.userByEmail.get(email)) throw taken();

      const passwordHash = await hashPassword(password);
      let id;
      try {
        id = sql.insertUser.run(fullName, email, affiliation, passwordHash, domain.isHacettepe ? 1 : 0, domain.role).lastInsertRowid;
      } catch (err) {
        if (isUniqueViolation(err, 'users.email')) throw taken(); // two requests at the same moment
        throw err;
      }
      const row = sql.userById.get(id);
      const session = startSession(row, req);
      const verification = await issueVerification(row);
      sendJson(res, 201, { ...portalState(session.auth), verification }, session.headers);
    },

    'POST /api/auth/login': async (req, res, { ip }) => {
      limit('login-ip', ip, 200, 15);
      const body = await readJson(req);
      const email = text(body.email).toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';
      if (!email || !password || password.length > 1000) {
        throw new HttpError(400, 'Please enter both your email address and password.');
      }
      limit('login', `${ip}|${email}`, 10, 15);
      limit('login-account', email, 50, 15);
      const row = sql.userByEmail.get(email);
      // Hash even when the account is unknown, so response time does not reveal who has one.
      const valid = await verifyPassword(password, row?.password_hash);
      if (!row || !valid) throw new HttpError(401, 'Invalid email or password.');

      sql.purgeChallenges.run(now());
      const challengeToken = randomBytes(24).toString('base64url');
      const code = newCode();
      sql.insertChallenge.run(sha256(challengeToken), row.id, sha256(`2fa:${row.id}:${code}`), now() + LOGIN_TTL_MS);
      const delivery = await deliverCode(row, code, 'login-2fa');
      if (!delivery.sent) throw new HttpError(502, 'The sign-in code could not be sent. Please try again in a few minutes.');
      sendJson(res, 200, {
        requires2FA: true,
        challengeToken,
        email: row.email,
        expiresInSeconds: LOGIN_TTL_MS / 1000,
        mailerMode: mailer.mode,
        ...delivery,
      });
    },

    'POST /api/auth/login/2fa': async (req, res, { ip }) => {
      limit('login-ip', ip, 200, 15);
      const body = await readJson(req);
      const challengeHash = sha256(text(body.challengeToken));
      const record = sql.challenge.get(challengeHash);
      if (!record) throw new HttpError(400, 'This sign-in attempt is no longer valid. Please sign in again.');
      assertCode({
        record,
        code: text(body.code),
        prefix: '2fa',
        miss: () => sql.missChallenge.run(challengeHash),
        drop: () => sql.dropChallenge.run(challengeHash),
      });
      sql.dropChallenge.run(challengeHash);
      const { auth, headers } = startSession(sql.userById.get(record.user_id), req);
      sendJson(res, 200, portalState(auth), headers);
    },

    'POST /api/auth/2fa/toggle': (req) => {
      requireUser(req);
      throw new HttpError(400, 'Six-digit email verification (2FA) is mandatory for all GC27 accounts and cannot be disabled.');
    },

    'POST /api/auth/verify-email/send': async (req, res) => {
      const auth = requireUser(req);
      if (auth.user.emailVerified) return sendJson(res, 200, { alreadyVerified: true, portal: portalState(auth) });
      limit('verify-send', auth.user.id, 6, 15);
      const verification = await issueVerification(sql.userById.get(auth.user.id));
      if (!verification.sent) throw new HttpError(502, 'The verification code could not be sent. Please try again in a few minutes.');
      return sendJson(res, 200, verification);
    },

    'POST /api/auth/verify-email/confirm': async (req, res) => {
      const auth = requireUser(req);
      limit('verify-confirm', auth.user.id, 30, 15);
      const body = await readJson(req);
      if (!auth.user.emailVerified) {
        assertCode({
          record: sql.verification.get(auth.user.id),
          code: text(body.code),
          prefix: 'verify',
          miss: () => sql.missVerification.run(auth.user.id),
          drop: () => sql.dropVerification.run(auth.user.id),
        });
        sql.markVerified.run(auth.user.id);
        sql.dropVerification.run(auth.user.id);
        promoteIfListed(sql.userById.get(auth.user.id));
        auth.user = formatUser(sql.userById.get(auth.user.id));
      }
      sendJson(res, 200, { verified: true, portal: portalState(auth) });
    },

    'POST /api/auth/password/forgot': async (req, res, { ip }) => {
      limit('forgot-ip', ip, 30, 15);
      const email = check.email((await readJson(req)).email);
      limit('forgot', email, 4, 15);
      const answer = { ok: true, message: 'If an account exists for this address, a reset code is on its way.' };
      const row = sql.userByEmail.get(email);
      if (row) {
        const code = newCode();
        sql.saveReset.run(row.id, sha256(`reset:${row.id}:${code}`), now() + VERIFY_TTL_MS);
        const delivery = deliverCode(row, code, 'reset');
        // Only wait for it in preview mode: a slower answer would reveal that the account exists.
        if (mailer.mode === 'dev-preview') Object.assign(answer, { devPreviewCode: (await delivery).devPreviewCode });
      }
      sendJson(res, 200, answer);
    },

    'POST /api/auth/password/reset': async (req, res, { ip }) => {
      limit('forgot-ip', ip, 30, 15);
      const body = await readJson(req);
      const email = check.email(body.email);
      const password = check.password(body.password);
      const code = text(body.code);
      const row = sql.userByEmail.get(email);
      const passwordHash = await hashPassword(password);
      try {
        assertCode({
          record: row && sql.reset.get(row.id),
          code,
          prefix: 'reset',
          miss: () => sql.missReset.run(row.id),
          drop: () => sql.dropReset.run(row.id),
        });
      } catch {
        // One answer for every case, so it does not reveal whether the account exists.
        throw new HttpError(400, 'This reset code is wrong or has expired. Please request a new one.');
      }
      transaction(db, () => {
        sql.setPassword.run(passwordHash, row.id);
        sql.dropReset.run(row.id);
        sql.dropVerification.run(row.id);
        sql.markVerified.run(row.id); // the code proved control of the mailbox
        sql.dropUserChallenges.run(row.id);
        sql.dropUserSessions.run(row.id);
        promoteIfListed(row);
      });
      sendJson(res, 200, { ok: true });
    },

    'POST /api/auth/logout': (req, res) => {
      if (currentSession(req)) sql.dropSession.run(requireUser(req).tokenHash);
      sendJson(res, 200, { authenticated: false }, { 'Set-Cookie': cookie('', 0, req) });
    },
  };

  return { routes, requireUser, requireAdmin };
}
