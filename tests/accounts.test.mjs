import assert from 'node:assert/strict';
import test from 'node:test';
import { PASSWORD, participant, startApp } from './helpers.mjs';

const MINUTE = 60_000;

test('session cookie is HttpOnly and SameSite, and Secure once the public address is https', async (t) => {
  const plain = await startApp(t);
  const cookie = (await plain.client().register('a@example.org')).headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.doesNotMatch(cookie, /Secure/);

  const secure = await startApp(t, { publicUrl: 'https://gc27.example.org' });
  const res = await secure.client().register('a@example.org');
  assert.match(res.headers.get('set-cookie'), /; Secure/);
  assert.match(res.headers.get('strict-transport-security'), /max-age=/);
});

test('passwords and tokens are never stored in readable form', async (t) => {
  const app = await startApp(t);
  const client = app.client();
  const { data } = await client.register('a@example.org');
  const token = client.cookie.split('=')[1];
  const dump = JSON.stringify(['users', 'sessions', 'email_verifications'].map((table) => app.db.prepare(`SELECT * FROM ${table}`).all()));
  for (const secret of [PASSWORD, token, data.verification.devPreviewCode]) assert.ok(!dump.includes(secret));
});

test('verification codes expire, stop after five misses, and only the newest works', async (t) => {
  let time = Date.parse('2027-01-10T09:00:00Z');
  const app = await startApp(t, { now: () => time });
  const client = app.client();
  const first = (await client.register('a@example.org')).data.verification.devPreviewCode;

  const second = (await client.post('/api/auth/verify-email/send')).data.devPreviewCode;
  if (first !== second) assert.equal((await client.post('/api/auth/verify-email/confirm', { code: first })).status, 400);

  time += 16 * MINUTE;
  const expired = await client.post('/api/auth/verify-email/confirm', { code: second });
  assert.equal(expired.status, 400);
  assert.match(expired.data.error, /expired/);

  const third = (await client.post('/api/auth/verify-email/send')).data.devPreviewCode;
  for (let i = 0; i < 5; i += 1) assert.equal((await client.post('/api/auth/verify-email/confirm', { code: '000000' })).status, 400);
  assert.equal((await client.post('/api/auth/verify-email/confirm', { code: third })).status, 429, 'the right code is too late');
  assert.equal((await client.get('/api/auth/me')).data.user.emailVerified, false);
});

test('a sign-in code works once, expires after ten minutes and stops after five misses', async (t) => {
  let time = Date.parse('2027-01-10T09:00:00Z');
  const app = await startApp(t, { now: () => time });
  await participant(app, 'a@example.org');
  const start = async () => (await app.client().post('/api/auth/login', { email: 'a@example.org', password: PASSWORD })).data;
  const finish = (attempt, code = attempt.devPreviewCode) => app.client().post('/api/auth/login/2fa', { challengeToken: attempt.challengeToken, code });

  const used = await start();
  assert.equal((await finish(used)).status, 200);
  assert.equal((await finish(used)).status, 400, 'a used code cannot be replayed');

  const old = await start();
  time += 11 * MINUTE;
  assert.equal((await finish(old)).status, 400);

  const guessed = await start();
  for (let i = 0; i < 5; i += 1) assert.equal((await finish(guessed, '000000')).status, 400);
  assert.equal((await finish(guessed)).status, 429);
});

test('sessions end after 14 days and on sign-out', async (t) => {
  let time = Date.parse('2027-01-10T09:00:00Z');
  const app = await startApp(t, { now: () => time });
  const client = await participant(app, 'a@example.org');
  assert.equal((await client.get('/api/auth/me')).data.authenticated, true);
  time += 14 * 24 * 60 * MINUTE + 1;
  assert.equal((await client.get('/api/auth/me')).data.authenticated, false);

  await client.login('a@example.org');
  const stolen = client.cookie;
  assert.equal((await client.post('/api/auth/logout')).status, 200);
  assert.equal((await client.get('/api/auth/me', { Cookie: stolen })).data.authenticated, false);
});

test('password reset replaces the password, ends every session and can be used once', async (t) => {
  const app = await startApp(t);
  const client = await participant(app, 'a@example.org');
  const visitor = app.client();
  const { devPreviewCode: code } = (await visitor.post('/api/auth/password/forgot', { email: 'a@example.org' })).data;

  assert.equal((await visitor.post('/api/auth/password/reset', { email: 'a@example.org', code: '000000', password: 'AnotherPass1' })).status, 400);
  assert.equal((await visitor.post('/api/auth/password/reset', { email: 'a@example.org', code, password: 'short' })).status, 400);
  assert.equal((await visitor.post('/api/auth/password/reset', { email: 'a@example.org', code, password: 'AnotherPass1' })).status, 200);
  assert.equal((await visitor.post('/api/auth/password/reset', { email: 'a@example.org', code, password: 'AnotherPass2' })).status, 400);

  assert.equal((await client.get('/api/auth/me')).data.authenticated, false);
  assert.equal((await app.client().login('a@example.org')).status, 401);
  assert.equal((await app.client().login('a@example.org', 'AnotherPass1')).status, 200);
});

test('sign-in and reset do not reveal who has an account', async (t) => {
  const app = await startApp(t, { mailerConfig: { webhookUrl: 'http://127.0.0.1:1/', from: 'a@example.org' } });
  await app.client().register('known@example.org');
  for (const path of ['/api/auth/login', '/api/auth/password/forgot', '/api/auth/password/reset']) {
    const send = (email) => app.client().post(path, { email, password: 'WrongPassword1', code: '123456' });
    const [known, unknown] = [await send('known@example.org'), await send('unknown@example.org')];
    assert.equal(known.status, unknown.status, path);
    assert.deepEqual(known.data, unknown.data, path);
  }
});

test('a mail outage neither loses the account nor leaks the code', async (t) => {
  const app = await startApp(t, { mailerConfig: { webhookUrl: 'http://127.0.0.1:1/', from: 'a@example.org' } });
  const client = app.client();
  const created = await client.register('a@example.org');
  assert.equal(created.status, 201);
  assert.equal(created.data.verification.sent, false);
  assert.equal(created.data.verification.devPreviewCode, undefined);
  assert.equal((await client.post('/api/auth/verify-email/send')).status, 502);
  assert.ok(app.logs.every((line) => !/\b\d{6}\b/.test(line)), 'codes stay out of the log');
});

test('ten simultaneous sign-ups with one address create one account', async (t) => {
  const app = await startApp(t);
  const results = await Promise.all(Array.from({ length: 10 }, () => app.client().register('same@example.org')));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, ...Array(9).fill(409)]);
  assert.equal(app.db.prepare('SELECT count(*) AS n FROM users').get().n, 1);
});

test('invalid sign-up data is refused with a readable message', async (t) => {
  const app = await startApp(t);
  const bad = [
    { email: 'no-at-sign' }, { email: 'a@b' }, { email: 'a b@example.org' }, { email: 'a@example.org\r\nBcc: x@example.org' },
    { email: ['a@example.org'] }, { email: null }, { password: 'short' }, { password: 'x'.repeat(129) }, { password: 12345678 },
    { fullName: ' ' }, { fullName: 'x'.repeat(121) }, { affiliation: '' },
  ];
  for (const extra of bad) {
    const res = await app.client().register('a@example.org', extra);
    assert.equal(res.status, 400, JSON.stringify(extra));
    assert.ok(res.data.error.length > 10);
  }
  assert.equal(app.db.prepare('SELECT count(*) AS n FROM users').get().n, 0);
});

test('repeated attempts are slowed down per account, without locking out a shared network', async (t) => {
  let time = Date.parse('2027-01-10T09:00:00Z');
  const app = await startApp(t, { enableRateLimit: true, now: () => time });
  await app.client().register('a@example.org');
  const attempt = (email, password = 'WrongPassword1') => app.client().post('/api/auth/login', { email, password });
  for (let i = 0; i < 10; i += 1) assert.equal((await attempt('a@example.org')).status, 401);
  const blocked = await attempt('a@example.org', PASSWORD);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  assert.equal((await attempt('b@example.org')).status, 401, 'a colleague on the same network is not blocked');
  time += 16 * MINUTE;
  assert.equal((await attempt('a@example.org', PASSWORD)).status, 200);
});

test('X-Forwarded-For counts only when a proxy is configured', async (t) => {
  const flood = async (app) => {
    const seen = new Set();
    for (let i = 0; i < 62; i += 1) {
      seen.add((await app.client().post('/api/auth/register', {}, { 'X-Forwarded-For': `10.0.0.${i}` })).status);
    }
    return seen;
  };
  assert.ok((await flood(await startApp(t, { enableRateLimit: true }))).has(429), 'a made-up header must not reset the limit');
  assert.ok(!(await flood(await startApp(t, { enableRateLimit: true, trustProxy: 1 }))).has(429));
});
