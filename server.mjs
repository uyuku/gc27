import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAdmin } from './server/admin.mjs';
import { createAuth } from './server/auth.mjs';
import { ROOT_DIR, assertSafeToStart, loadEnvFile, readConfig } from './server/config.mjs';
import { openDatabase } from './server/db.mjs';
import {
  HttpError, clientIp, createRateLimiter, isCrossSite, securityHeaders, sendJson, sendText,
} from './server/http.mjs';
import { createMailer } from './server/mailer.mjs';
import { createPortal } from './server/portal.mjs';
import { createStaticHandler } from './server/static.mjs';

/**
 * Builds the GC27 application without listening. Tests pass `dbPath: ':memory:'`,
 * a fixed `now` and so on; `npm start` uses the environment (see .env.example).
 */
export function createApp({
  dbPath = readConfig().dbPath,
  uploadsDir,
  distDir = join(ROOT_DIR, 'dist-fullstack'),
  enableRateLimit = true,
  mailerConfig = {},
  adminEmails = [],
  publicUrl = '',
  trustProxy = 0,
  now = Date.now,
  log = (message) => console.error(`${new Date().toISOString()} ${message}`),
} = {}) {
  const scratch = dbPath === ':memory:' && !uploadsDir ? mkdtempSync(join(tmpdir(), 'gc27-')) : null;
  const config = {
    uploadsDir: uploadsDir || scratch || join(dirname(dbPath), 'uploads'),
    adminEmails,
    publicUrl,
    trustProxy,
  };
  const db = openDatabase(dbPath);
  const mailer = createMailer(mailerConfig);
  const limit = createRateLimiter({ enabled: enableRateLimit, now });

  let auth;
  const shared = { db, mailer, config, limit, now, log, getAuth: () => auth };
  const portal = createPortal(shared);
  auth = createAuth({ ...shared, portalState: portal.portalState });
  const admin = createAdmin(shared);
  const serveStatic = createStaticHandler(distDir);
  const healthCheck = db.prepare('SELECT 1 AS ok');

  const routes = {
    'GET /api/health': (req, res) => sendJson(res, 200, { ok: healthCheck.get().ok === 1 }),
    ...auth.routes,
    ...portal.routes,
    ...admin.routes,
  };
  const knownPaths = new Set(Object.keys(routes).map((key) => key.split(' ')[1]));

  async function handleApi(req, res, url) {
    let id;
    const pattern = url.pathname.replace(/^(\/api\/(?:admin\/)?(?:abstracts|registrations))\/([^/]+)/, (_, prefix, value) => {
      id = value;
      return `${prefix}/:id`;
    });
    const key = `${req.method} ${pattern}`;
    if (!Object.hasOwn(routes, key)) {
      if (!knownPaths.has(pattern)) throw new HttpError(404, 'Endpoint not found.');
      const allow = Object.keys(routes).filter((item) => item.endsWith(` ${pattern}`)).map((item) => item.split(' ')[0]);
      throw new HttpError(405, 'This address does not support that request.', { Allow: allow.join(', ') });
    }
    if (id !== undefined && !/^[1-9]\d{0,14}$/.test(id)) throw new HttpError(400, 'Invalid ID.');
    if (req.method !== 'GET' && isCrossSite(req, config.publicUrl)) {
      throw new HttpError(403, 'Requests from other websites are not accepted.');
    }
    await routes[key](req, res, { url, id: Number(id), ip: clientIp(req, config.trustProxy) });
  }

  async function handleRequest(req, res) {
    const https = config.publicUrl.startsWith('https:');
    for (const [name, value] of Object.entries(securityHeaders({ https }))) res.setHeader(name, value);
    // A fixed base: a malformed path or Host header must never throw outside the handler.
    const target = `http://gc27.invalid${(req.url || '/').startsWith('/') ? req.url : '/'}`;
    if (!URL.canParse(target)) return sendText(res, 400, 'Bad Request');
    const url = new URL(target);
    if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url.pathname);
    return handleApi(req, res, url);
  }

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) log(`${req.method} ${req.url}: ${err.stack || err}`);
      if (res.headersSent) return res.destroy();
      return sendJson(res, status, { error: status === 500 ? 'Internal server error.' : err.message }, err.headers);
    });
  });
  server.requestTimeout = 60_000;
  server.headersTimeout = 20_000;

  return {
    server,
    db,
    config,
    mailerMode: mailer.mode,
    /** Finish running requests, then close the database. */
    async close() {
      const closed = new Promise((done) => server.close(() => done()));
      server.closeIdleConnections();
      setTimeout(() => server.closeAllConnections(), 5_000).unref();
      await closed;
      db.close();
      if (scratch) await rm(scratch, { recursive: true, force: true });
    },
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    loadEnvFile();
    const config = readConfig();
    assertSafeToStart(config, createMailer(config.mailer).mode);
    const app = createApp({ ...config, mailerConfig: config.mailer });
    app.server.on('error', (err) => {
      console.error(err.code === 'EADDRINUSE' ? `Port ${config.port} is already in use. Set PORT to another number.` : err.message);
      process.exit(1);
    });
    app.server.listen(config.port, config.host, () => {
      console.log(`GC27 server listening on http://${config.host}:${app.server.address().port}`);
      console.log(`Database: ${config.dbPath}`);
      console.log(app.mailerMode === 'dev-preview'
        ? 'E-mail: preview mode. Verification codes are shown on screen; nothing is sent.'
        : `E-mail: ${app.mailerMode}`);
    });
    let stopping = false;
    for (const signal of ['SIGINT', 'SIGTERM']) {
      process.on(signal, () => {
        if (stopping) process.exit(1);
        stopping = true;
        app.close().then(() => process.exit(0));
      });
    }
  } catch (err) {
    console.error(`GC27 could not start.\n${err.message}`);
    process.exit(1);
  }
}
