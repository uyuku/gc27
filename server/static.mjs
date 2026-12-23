import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { sendText } from './http.mjs';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};
const PAGES = { '/': 'index.html', '/index.html': 'index.html', '/admin': 'admin.html', '/favicon.svg': 'favicon.svg' };

/** Serves the built site from one folder: the two pages, the icon and /assets/. Nothing else exists. */
export function createStaticHandler(distDir) {
  const assetsRoot = resolve(distDir, 'assets') + sep;

  function locate(pathname) {
    if (Object.hasOwn(PAGES, pathname)) return resolve(distDir, PAGES[pathname]);
    if (!pathname.startsWith('/assets/')) return null;
    let relative;
    try {
      relative = decodeURIComponent(pathname.slice(1));
    } catch {
      return null;
    }
    if (/[\0:\\]/.test(relative)) return null;
    const file = resolve(distDir, relative);
    return file.startsWith(assetsRoot) && Object.hasOwn(MIME_TYPES, extname(file).toLowerCase()) ? file : null;
  }

  return async function serveStatic(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });

    const file = locate(pathname);
    const info = file ? await stat(file).catch(() => null) : null;
    if (!info?.isFile()) {
      if (pathname === '/' && file) {
        return sendText(res, 503, 'The website has not been built yet. Run: npm run build:fullstack');
      }
      return sendText(res, 404, 'Not Found');
    }

    const ext = extname(file).toLowerCase();
    const etag = `"${info.size.toString(36)}-${Math.trunc(info.mtimeMs).toString(36)}"`;
    // Vite puts a content hash in the names of its own bundles; those never change.
    const hashed = /-[\w-]{8}\.(?:js|css)$/.test(file);
    const headers = {
      ETag: etag,
      'Cache-Control': ext === '.html' ? 'no-cache' : (hashed ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'),
    };
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, headers);
      return res.end();
    }
    res.writeHead(200, { ...headers, 'Content-Type': MIME_TYPES[ext], 'Content-Length': info.size });
    if (req.method === 'HEAD') return res.end();
    return pipeline(createReadStream(file), res).catch(() => res.destroy());
  };
}
