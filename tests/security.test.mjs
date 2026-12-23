import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { join } from 'node:path';
import test from 'node:test';
import { abstractInput, participant, startApp, tempDir } from './helpers.mjs';

/** Sends bytes exactly as given; fetch() would tidy up a malformed request. */
function raw(app, text) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(app.server.address().port, '127.0.0.1', () => socket.write(text));
    let answer = '';
    socket.setTimeout(3000, () => socket.destroy());
    socket.on('data', (chunk) => { answer += chunk; });
    socket.on('close', () => resolve(answer));
    socket.on('error', reject);
  });
}

test('malformed requests get an error and never stop the server', async (t) => {
  const app = await startApp(t);
  const targets = ['//', '///x', '/\\..\\server.mjs', '/%', '/%zz', '/assets/%00', '*', 'http://other.example/api/health', '/api/abstracts/%2e%2e', `/${'a'.repeat(4000)}`];
  for (const target of targets) {
    const answer = await raw(app, `GET ${target} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`);
    assert.match(answer, /^HTTP\/1\.1 (200|4\d\d) /, target);
  }
  assert.match(await raw(app, 'GET / HTTP/1.1\r\nHost: bad host [\r\nConnection: close\r\n\r\n'), /^HTTP\/1\.1 [2345]/);
  assert.equal((await app.client().get('/api/health')).status, 200);

  const client = app.client();
  const send = (body, type = 'application/json') => fetch(`${app.base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': type }, body });
  for (const body of ['null', '[]', '"text"', '{', '{"email":']) assert.equal((await send(body)).status, 400, body);
  assert.equal((await send('{"email":"a@example.org"}', 'text/plain')).status, 415);
  assert.equal((await send(JSON.stringify({ email: 'x'.repeat(70_000) }))).status, 413);
  assert.equal((await client.get('/api/nothing')).status, 404);
  const wrong = await client.delete('/api/health');
  assert.equal(wrong.status, 405);
  assert.equal(wrong.headers.get('allow'), 'GET');
  assert.deepEqual(app.logs, [], 'none of this is an internal error');
});

test('requests started by another website are refused', async (t) => {
  const app = await startApp(t, { publicUrl: 'https://gc27.example.org' });
  const client = await participant(app, 'a@example.org');
  const body = { category: 'Industry' };
  assert.equal((await client.post('/api/registration', body, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await client.post('/api/registration', body, { Origin: 'null' })).status, 403);
  assert.equal((await client.post('/api/registration', body, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await client.post('/api/registration', body, { 'X-CSRF-Token': 'wrong' })).status, 403);
  assert.equal((await client.post('/api/registration', body, { Origin: 'https://gc27.example.org' })).status, 200);
  assert.equal((await app.client().post('/api/auth/login', { email: 'a@example.org', password: 'x' }, { Origin: 'https://evil.example' })).status, 403, 'login CSRF');

  const other = await participant(app, 'b@example.org');
  assert.equal((await client.post('/api/registration', body, { 'X-CSRF-Token': other.csrf })).status, 403, 'a token belongs to one session');
});

test('SQL in any field is stored or searched as plain text', async (t) => {
  const app = await startApp(t, { adminEmails: ['admin@example.org'] });
  const admin = await participant(app, 'admin@example.org');
  const attack = "x'); DROP TABLE users; --";
  const client = await participant(app, 'a@example.org', { fullName: attack, affiliation: "' OR '1'='1" });
  await client.post('/api/registration', { category: 'Industry', notes: attack });
  const { id } = (await client.post('/api/abstracts', abstractInput({ title: attack }))).data;
  assert.equal((await client.get(`/api/abstracts/${id}`)).data.abstract.title, attack);
  for (const q of [attack, "' OR 1=1 --", '" OR ""="', "%' UNION SELECT password_hash FROM users --"]) {
    for (const field of ['q', 'status', 'track', 'format', 'category']) {
      for (const list of ['registrations', 'abstracts']) {
        const res = await admin.get(`/api/admin/${list}?${field}=${encodeURIComponent(q)}`);
        assert.ok(res.status === 200 || res.status === 400);
        assert.ok(!res.text.includes('password'));
      }
    }
  }
  for (const bad of ['1 OR 1=1', "1'", '-1', '0', '1e3', '../1']) assert.equal((await client.get(`/api/abstracts/${encodeURIComponent(bad)}`)).status, 400, bad);
  assert.equal((await client.post('/api/auth/login', { email: "' OR 1=1 --", password: 'x' })).status, 401);
  assert.equal(app.db.prepare('SELECT count(*) AS n FROM users').get().n, 2);
});

test('HTML typed by participants is never markup', async (t) => {
  const app = await startApp(t);
  const attack = '<img src=x onerror=alert(1)>';
  const client = await participant(app, 'a@example.org', { fullName: attack });
  await client.post('/api/registration', { category: 'Industry', affiliation: `"><script>alert(1)</script>` });
  const page = await client.get('/api/registration/confirmation');
  assert.ok(!page.text.includes('<img src=x') && !page.text.includes('<script'));
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
  const api = await client.get('/api/auth/me');
  assert.match(api.headers.get('content-type'), /application\/json/);
  assert.equal(api.data.user.fullName, attack, 'stored as typed, escaped where shown');
});

test('invisible direction characters cannot disguise a name', async (t) => {
  const app = await startApp(t);
  const { data } = await app.client().register('a@example.org', { fullName: 'Ada\u202e Lovelace\u0000' });
  assert.equal(data.user.fullName, 'Ada Lovelace');
});

test('only built files are served, with caching, and nothing above the folder', async (t) => {
  const distDir = tempDir();
  mkdirSync(join(distDir, 'assets', 'photos'), { recursive: true });
  writeFileSync(join(distDir, 'index.html'), '<!doctype html><title>home</title>');
  writeFileSync(join(distDir, 'admin.html'), '<!doctype html><title>admin</title>');
  writeFileSync(join(distDir, 'secret.txt'), 'secret');
  writeFileSync(join(distDir, 'assets', 'index-abc.js'), 'export {}');
  writeFileSync(join(distDir, 'assets', 'photos', 'a.webp'), 'x');
  const app = await startApp(t, { distDir });
  const get = (path, headers) => app.client().get(path, headers);

  const home = await get('/');
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-security-policy'), /script-src 'self'(;|$)/);
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await get('/admin')).status, 200);
  const js = await get('/assets/index-abc.js');
  assert.equal(js.status, 200, 'nested paths work on Windows too');
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.equal((await get('/assets/photos/a.webp')).status, 200);
  assert.equal((await get('/assets/index-abc.js', { 'If-None-Match': js.headers.get('etag') })).status, 304);

  for (const path of ['/secret.txt', '/server.mjs', '/package.json', '/.env', '/assets/../secret.txt', '/assets/%2e%2e/secret.txt', '/assets/..%2fsecret.txt', '/assets/..%5csecret.txt', '/assets/', '/assets/photos', '/assets/missing.js']) {
    assert.equal((await get(path)).status, 404, path);
  }
});

test('without a build the server explains what to run', async (t) => {
  const app = await startApp(t, { distDir: tempDir() });
  const res = await app.client().get('/');
  assert.equal(res.status, 503);
  assert.match(res.text, /npm run build:fullstack/);
});

test('mixed traffic from many participants at once', async (t) => {
  const app = await startApp(t);
  const people = await Promise.all(Array.from({ length: 12 }, (_, i) => participant(app, `p${i}@example.org`)));
  const results = await Promise.all(people.flatMap((client) => [
    client.post('/api/registration', { category: 'Industry' }),
    ...Array.from({ length: 5 }, () => client.post('/api/abstracts', abstractInput())),
    client.get('/api/auth/me'),
  ]));
  assert.ok(results.every((res) => res.status < 300), [...new Set(results.map((r) => r.status))].join());
  const codes = app.db.prepare('SELECT reference_code FROM abstracts').all();
  assert.equal(codes.length, 60);
  assert.equal(new Set(codes.map((row) => row.reference_code)).size, 60);
  assert.deepEqual(app.logs, []);
});
