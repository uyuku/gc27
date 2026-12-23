import { timingSafeEqual } from 'node:crypto';

const MAX_JSON_BYTES = 64 * 1024;
const MAX_DISCARDED_BYTES = 50 * 1024 * 1024;

export class HttpError extends Error {
  constructor(status, message, headers = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

/** Sent with every response. Google Fonts is the only outside origin the pages use. */
export function securityHeaders({ https }) {
  return {
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' https://fonts.googleapis.com",
      'font-src https://fonts.gstatic.com',
      "img-src 'self' data:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    ...(https ? { 'Strict-Transport-Security': 'max-age=15552000' } : {}),
  };
}

export function sendJson(res, status, data, headers = {}) {
  const payload = Buffer.from(JSON.stringify(data), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': payload.length,
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(payload);
}

export function sendText(res, status, text, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(text);
}

/** RFC 6266: an ASCII fallback plus the real UTF-8 name. */
export function attachment(filename) {
  const ascii = filename.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/["\\%]/g, '_').trim() || 'download';
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export async function readBody(req, maxBytes) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes <= maxBytes) chunks.push(chunk);
    else chunks.length = 0;
    // Discard a moderate excess: cutting the connection mid-upload would hide the message below.
    if (bytes > maxBytes + MAX_DISCARDED_BYTES) break;
  }
  if (bytes > maxBytes) {
    const size = maxBytes >= 1024 * 1024 ? `${maxBytes / 1024 / 1024} MB` : `${maxBytes / 1024} KB`;
    throw new HttpError(413, `This is larger than the limit of ${size}.`);
  }
  return Buffer.concat(chunks);
}

/** Always returns a plain object. Requiring the JSON type also blocks cross-site HTML form posts. */
export async function readJson(req) {
  const raw = (await readBody(req, MAX_JSON_BYTES)).toString('utf8').trim();
  if (!raw) return {};
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'Send this request as application/json.');
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'Invalid JSON payload.');
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new HttpError(400, 'Invalid JSON payload.');
  }
  return data;
}

export function parseCookies(header) {
  const cookies = Object.create(null);
  for (const part of String(header || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }
  return cookies;
}

export function constantEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/** Client address. X-Forwarded-For is only believed for the configured number of proxies. */
export function clientIp(req, trustProxy) {
  const direct = req.socket.remoteAddress || 'unknown';
  if (!trustProxy) return direct;
  const hops = String(req.headers['x-forwarded-for'] || '').split(',').map((item) => item.trim()).filter(Boolean);
  return hops[hops.length - trustProxy] || direct;
}

/**
 * Browsers send Origin (and Sec-Fetch-Site) with every state-changing request.
 * Reject the ones another site started. Requests without either header, such as
 * curl, carry no ambient cookies and pass.
 */
export function isCrossSite(req, publicUrl) {
  const { origin } = req.headers;
  if (origin) {
    if (publicUrl && origin === new URL(publicUrl).origin) return false;
    if (!URL.canParse(origin)) return true;
    return new URL(origin).host !== req.headers.host;
  }
  return req.headers['sec-fetch-site'] === 'cross-site';
}

/** Fixed-window counters in memory. One server process owns the database, so that is enough. */
export function createRateLimiter({ enabled = true, now = Date.now } = {}) {
  const windows = new Map();
  let nextSweep = 0;
  return function limit(name, key, max, minutes) {
    if (!enabled) return;
    const time = now();
    if (time > nextSweep) {
      for (const [id, entry] of windows) if (entry.resetAt <= time) windows.delete(id);
      nextSweep = time + 60_000;
    }
    const id = `${name}:${key}`;
    let entry = windows.get(id);
    if (!entry || entry.resetAt <= time) {
      entry = { count: 0, resetAt: time + minutes * 60_000 };
      windows.set(id, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      const wait = Math.ceil((entry.resetAt - time) / 1000);
      throw new HttpError(429, `Too many attempts. Please try again in ${Math.ceil(wait / 60)} minutes.`, { 'Retry-After': String(wait) });
    }
  };
}
