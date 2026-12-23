import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.mjs';

export const PASSWORD = 'GreenChem2027!';
export const BODY = 'This study investigates recyclable deep eutectic solvent systems for the mild catalytic fixation of carbon dioxide into cyclic carbonates.';
export const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

export function abstractInput(overrides = {}) {
  return {
    track: '01 · Green Chemistry',
    presentationFormat: 'Oral Presentation',
    title: 'Catalytic CO2 conversion in deep eutectic solvents',
    authors: 'Z. Çağlar, M. Yılmaz',
    affiliation: 'Hacettepe University',
    keywords: 'CO2, catalysis',
    body: BODY,
    ...overrides,
  };
}

const tempDirs = [];
process.on('exit', () => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

/** A temporary folder, removed at exit: by then every database and server using it is closed. */
export function tempDir() {
  tempDirs.push(mkdtempSync(join(tmpdir(), 'gc27-test-')));
  return tempDirs.at(-1);
}

/** Starts the real server on a free port with an in-memory database. */
export async function startApp(t, options = {}) {
  const logs = [];
  const app = createApp({ dbPath: ':memory:', enableRateLimit: false, log: (line) => logs.push(line), ...options });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  t.after(() => app.close());
  const base = `http://127.0.0.1:${app.server.address().port}`;
  return Object.assign(app, { base, logs, client: () => new Client(base) });
}

/** One browser: keeps its session cookie and CSRF token. */
export class Client {
  constructor(base) {
    this.base = base;
    this.cookie = '';
    this.csrf = '';
  }

  async request(method, path, body, headers = {}) {
    const binary = Buffer.isBuffer(body);
    const res = await fetch(this.base + path, {
      method,
      redirect: 'manual',
      headers: {
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        ...(this.csrf ? { 'X-CSRF-Token': this.csrf } : {}),
        ...(body !== undefined && !binary ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined || binary ? body : JSON.stringify(body),
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) this.cookie = setCookie.split(';')[0];
    const bytes = Buffer.from(await res.arrayBuffer());
    const text = bytes.toString('utf8');
    let data = null;
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    const portal = data?.portal ?? data;
    if (portal?.csrfToken) this.csrf = portal.csrfToken;
    return { status: res.status, headers: res.headers, data, text, bytes };
  }

  get(path, headers) { return this.request('GET', path, undefined, headers); }

  post(path, body, headers) { return this.request('POST', path, body, headers); }

  put(path, body, headers) { return this.request('PUT', path, body, headers); }

  patch(path, body, headers) { return this.request('PATCH', path, body, headers); }

  delete(path, headers) { return this.request('DELETE', path, undefined, headers); }

  register(email, extra = {}) {
    return this.post('/api/auth/register', {
      fullName: 'Test Person', affiliation: 'Ankara University', email, password: PASSWORD, ...extra,
    });
  }

  async login(email, password = PASSWORD) {
    const first = await this.post('/api/auth/login', { email, password });
    if (first.status !== 200) return first;
    return this.post('/api/auth/login/2fa', { challengeToken: first.data.challengeToken, code: first.data.devPreviewCode });
  }

  upload(id, name, bytes) {
    return this.put(`/api/abstracts/${id}/file`, bytes, {
      'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(name),
    });
  }
}

/** Signs up and confirms the address, like a real participant in preview mode. */
export async function participant(app, email, extra) {
  const client = app.client();
  const { data } = await client.register(email, extra);
  const confirmed = await client.post('/api/auth/verify-email/confirm', { code: data.verification.devPreviewCode });
  if (confirmed.status !== 200) throw new Error(`Could not verify ${email}: ${confirmed.text}`);
  return client;
}

/** A tiny stored (uncompressed) ZIP, enough to look like a .docx file. */
export function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBytes = Buffer.from(name);
    const data = Buffer.from(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, data);
    centrals.push(central, nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(centrals.length / 2, 8);
  end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

export const DOCX = zip({ '[Content_Types].xml': '<Types/>', 'word/document.xml': '<w:document/>' });
