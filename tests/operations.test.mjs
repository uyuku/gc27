// Configuration, start-up, upgrades, the organizer command line and e-mail delivery.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import net from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import tls from 'node:tls';
import { ROOT_DIR, assertSafeToStart, readConfig } from '../server/config.mjs';
import { buildMessage, sendSmtp } from '../server/smtp.mjs';
import { PASSWORD, participant, startApp, tempDir } from './helpers.mjs';

test('the server refuses to show codes on screen where others could reach it', () => {
  const check = (env, mode = 'dev-preview') => assertSafeToStart(readConfig(env), mode);
  check({});
  check({ GC27_PUBLIC_URL: 'http://localhost:3000' });
  for (const env of [{ HOST: '0.0.0.0' }, { NODE_ENV: 'production' }, { GC27_PUBLIC_URL: 'https://gc27.example.org' }]) {
    assert.throws(() => check(env), /No e-mail provider/, JSON.stringify(env));
    check(env, 'smtp');
    check({ ...env, GC27_ALLOW_PREVIEW_CODES: '1' });
  }
  for (const env of [{ PORT: 'abc' }, { PORT: '70000' }, { GC27_TRUST_PROXY: 'yes' }, { GC27_PUBLIC_URL: 'gc27' }]) {
    assert.throws(() => readConfig(env), JSON.stringify(env));
  }
});

test('.env.example lists exactly the settings the server reads', () => {
  const read = new Set(readFileSync(join(ROOT_DIR, 'server/config.mjs'), 'utf8').match(/\b(?:GC27_[A-Z_]+|HOST|PORT)\b/g));
  const example = readFileSync(join(ROOT_DIR, '.env.example'), 'utf8');
  const listed = new Set([...example.matchAll(/^([A-Z0-9_]+)=/gm)].map((match) => match[1]));
  assert.deepEqual([...listed].sort(), [...read].sort());
  assert.match(example, /^GC27_SMTP_PASS=$/m, 'no secret in the example');
});

test('npm start: listens, reports a busy port, stops cleanly and keeps its data', async (t) => {
  const dir = tempDir();
  const env = { ...process.env, PORT: '0', HOST: '127.0.0.1', GC27_DATA_DIR: dir, NODE_ENV: '', GC27_PUBLIC_URL: '', GC27_SMTP_HOST: '', GC27_MAIL_WEBHOOK: '' };
  const start = async () => {
    const child = spawn(process.execPath, ['server.mjs'], { cwd: ROOT_DIR, env });
    t.after(() => child.kill('SIGKILL'));
    const url = await new Promise((resolve, reject) => {
      let output = '';
      const read = (chunk) => {
        output += chunk;
        const match = output.match(/listening on (http:\S+)/);
        if (match) resolve(match[1]);
      };
      child.stdout.on('data', read);
      child.stderr.on('data', read);
      child.on('exit', () => reject(new Error(output)));
    });
    return { child, url };
  };
  const post = (url, path, body) => fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  const first = await start();
  assert.equal((await post(first.url, '/api/auth/register', { fullName: 'A B', affiliation: 'XY', email: 'a@example.org', password: PASSWORD })).status, 201);
  const busy = spawnSync(process.execPath, ['server.mjs'], { cwd: ROOT_DIR, env: { ...env, PORT: new URL(first.url).port }, encoding: 'utf8' });
  assert.equal(busy.status, 1);
  assert.match(busy.stderr, /already in use/);
  const stopped = new Promise((resolve) => first.child.once('exit', resolve));
  first.child.kill('SIGTERM');
  await stopped;

  const second = await start();
  assert.equal((await post(second.url, '/api/auth/login', { email: 'a@example.org', password: PASSWORD })).status, 200);
});

test('a database from the previous version is upgraded in place', async (t) => {
  const dbPath = join(tempDir(), 'gc27.db');
  const old = new DatabaseSync(dbPath);
  old.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, affiliation TEXT NOT NULL,
      password_hash TEXT NOT NULL, is_hacettepe INTEGER NOT NULL DEFAULT 0, hacettepe_role TEXT NOT NULL DEFAULT '', email_verified INTEGER NOT NULL DEFAULT 0,
      two_factor_enabled INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE abstracts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, reference_code TEXT NOT NULL UNIQUE,
      track TEXT NOT NULL, presentation_format TEXT NOT NULL, title TEXT NOT NULL, authors TEXT NOT NULL, affiliation TEXT NOT NULL, keywords TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'submitted', created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE registrations (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, category TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'registered', updated_at TEXT NOT NULL DEFAULT (datetime('now')));`);
  const hash = `aa:${scryptSync(PASSWORD, 'aa', 64).toString('hex')}`;
  old.prepare("INSERT INTO users (full_name, email, affiliation, password_hash, email_verified) VALUES ('Old User', 'old@example.org', 'METU', ?, 1)").run(hash);
  old.exec(`INSERT INTO registrations (user_id, category, notes) VALUES (1, 'Industry', 'kept');
    INSERT INTO abstracts (user_id, reference_code, track, presentation_format, title, authors, affiliation, body)
    VALUES (1, 'GC27-ABCDEF', '01 · Green Chemistry', 'Flash Talk', 'Old title', 'O. User', 'METU', 'text');`);
  old.close();

  const app = await startApp(t, { dbPath });
  const client = app.client();
  const { data } = await client.login('old@example.org');
  assert.equal(data.registration.notes, 'kept');
  assert.equal(data.registration.affiliation, 'METU');
  assert.match(data.registration.referenceCode, /^GC27-R-[A-F0-9]{6}$/);
  assert.equal(data.abstracts[0].referenceCode, 'GC27-ABCDEF');
  assert.ok(data.abstracts[0].submittedAt);
  assert.equal(data.user.isAdmin, false);
  assert.equal(app.db.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
});

test('organizers are managed from the command line', async (t) => {
  const dir = tempDir();
  const app = await startApp(t, { dbPath: join(dir, 'gc27.db') });
  const client = await participant(app, 'a@example.org');
  const cli = (...args) => spawnSync(process.execPath, ['scripts/admin.mjs', ...args], { cwd: ROOT_DIR, encoding: 'utf8', env: { ...process.env, GC27_DATA_DIR: dir, GC27_ADMIN_EMAILS: '' } });
  assert.match(cli('list').stdout, /No organizers yet/);
  assert.equal(cli('grant', 'nobody@example.org').status, 1);
  assert.equal(cli('make-admin').status, 1);
  assert.equal(cli('grant', 'A@Example.org').status, 0);
  assert.equal((await client.get('/api/admin/summary')).status, 200, 'works while the server runs');
  assert.match(cli('list').stdout, /a@example\.org/);
  assert.equal(cli('revoke', 'a@example.org').status, 0);
  assert.equal((await client.get('/api/admin/summary')).status, 403);
});

/** A pretend mail server that records what it receives. */
function fakeSmtp(t, { cert, starttls = false, implicit = false, auth = 'PLAIN LOGIN', rejectLogin = false } = {}) {
  const seen = { messages: [], commands: [], encrypted: false };
  function serve(socket, encrypted) {
    let data = null;
    let buffer = '';
    let loginStep = 0;
    seen.encrypted = encrypted;
    socket.on('error', () => {});
    const say = (line) => socket.write(`${line}\r\n`);
    const onData = (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data !== null) {
          if (line === '.') { seen.messages.push(data); data = null; say('250 queued'); } else data += `${line}\r\n`;
          continue;
        }
        seen.commands.push(line);
        if (loginStep) { loginStep += 1; say(loginStep === 3 ? '235 ok' : '334 UGFzc3dvcmQ6'); if (loginStep === 3) loginStep = 0; continue; }
        if (line.startsWith('EHLO')) {
          say('250-test');
          if (starttls && !encrypted) say('250-STARTTLS');
          say(`250 AUTH ${auth}`);
        } else if (line === 'STARTTLS') {
          say('220 go');
          socket.off('data', onData);
          serve(new tls.TLSSocket(socket, { isServer: true, ...cert }), true);
        } else if (line.startsWith('AUTH PLAIN')) say(rejectLogin ? '535 no' : '235 ok');
        else if (line === 'AUTH LOGIN') { loginStep = 1; say('334 VXNlcm5hbWU6'); } else if (line === 'DATA') { data = ''; say('354 go'); } else if (line === 'QUIT') { say('221 bye'); socket.end(); } else say('250 ok');
      }
    };
    socket.on('data', onData);
    if (!encrypted || implicit) say('220 test');
  }
  const server = implicit ? tls.createServer(cert, (socket) => serve(socket, true)) : net.createServer((socket) => serve(socket, false));
  t.after(() => server.close());
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ port: server.address().port, seen })));
}

function decodeBody(message) {
  return Buffer.from(message.split('\r\n\r\n')[1], 'base64').toString('utf8');
}

test('SMTP: unencrypted servers are refused unless allowed, and codes arrive', async (t) => {
  const { port, seen } = await fakeSmtp(t);
  const mail = { from: 'GC27 <gc27@example.org>', to: 'a@example.org', subject: 'x', text: 'y' };
  await assert.rejects(sendSmtp({ host: '127.0.0.1', port, secure: false }, mail), /no encryption/);
  assert.equal(seen.messages.length, 0);

  const app = await startApp(t, { mailerConfig: { smtpHost: '127.0.0.1', smtpPort: port, smtpAllowPlaintext: true, from: 'GC27 Çağrı <gc27@example.org>' } });
  const client = app.client();
  const created = await client.register('a@example.org', { fullName: 'Ayşe Demir' });
  assert.equal(created.data.verification.devPreviewCode, undefined, 'a real mail setup never returns the code');
  const text = decodeBody(seen.messages[0]);
  assert.match(text, /Hello Ayşe Demir/);
  assert.equal((await client.post('/api/auth/verify-email/confirm', { code: text.match(/\b\d{6}\b/)[0] })).status, 200);

  await client.post('/api/registration', { category: 'Industry' });
  for (let i = 0; i < 50 && seen.messages.length < 2; i += 1) await new Promise((resolve) => { setTimeout(resolve, 20); });
  assert.match(decodeBody(seen.messages[1]), /GC27-R-[A-F0-9]{6}/);
});

test('SMTP: STARTTLS, implicit TLS, both sign-in methods and certificate checks', async (t) => {
  const dir = tempDir();
  const [keyFile, certFile] = [join(dir, 'key.pem'), join(dir, 'cert.pem')];
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '1',
      '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', keyFile, '-out', certFile], { stdio: 'ignore' });
  } catch {
    t.skip('needs the openssl command to make a temporary certificate');
    return;
  }
  const cert = { key: readFileSync(keyFile), cert: readFileSync(certFile) };
  const mail = { from: 'gc27@example.org', to: 'a@example.org', subject: 'Test', text: 'Hello' };
  const account = { host: '127.0.0.1', user: 'user', pass: 'p$ss', tlsOptions: { ca: cert.cert } };

  const upgrade = await fakeSmtp(t, { cert, starttls: true });
  await sendSmtp({ ...account, port: upgrade.port, secure: false }, mail);
  assert.equal(upgrade.seen.messages.length, 1);
  assert.ok(upgrade.seen.commands.indexOf('STARTTLS') < upgrade.seen.commands.findIndex((line) => line.startsWith('AUTH')), 'password only after encryption');

  const implicit = await fakeSmtp(t, { cert, implicit: true, auth: 'LOGIN' });
  await sendSmtp({ ...account, port: implicit.port, secure: true }, mail);
  assert.equal(implicit.seen.messages.length, 1);
  assert.ok(implicit.seen.commands.includes(Buffer.from('p$ss').toString('base64')));

  await assert.rejects(sendSmtp({ ...account, port: implicit.port, secure: true, tlsOptions: {} }, mail), /certificate/i);
  const refuses = await fakeSmtp(t, { cert, implicit: true, rejectLogin: true });
  await assert.rejects(sendSmtp({ ...account, port: refuses.port, secure: true }, mail), (err) => /user name or password/.test(err.message) && !err.message.includes('p$ss'));
});

test('mail headers cannot be injected and long Turkish subjects are encoded', () => {
  const message = buildMessage({
    from: 'GC27 <gc27@example.org>', to: 'a@example.org', subject: 'Özet\r\nBcc: victim@example.org çok uzun bir başlık metni burada devam ediyor', text: '.\nline',
  });
  const headers = message.split('\r\n\r\n')[0].split('\r\n');
  assert.ok(headers.every((line) => !/^Bcc:/i.test(line)));
  assert.ok(headers.every((line) => line.length <= 78 && /^[\x20-\x7e]*$/.test(line)));
  assert.throws(() => buildMessage({ from: 'gc27@example.org', to: 'a@example.org>\r\nRCPT TO:<b@example.org', subject: 'x', text: 'y' }));
});
