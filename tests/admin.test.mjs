import assert from 'node:assert/strict';
import test from 'node:test';
import { csvCell } from '../server/csv.mjs';
import { PDF, abstractInput, participant, startApp } from './helpers.mjs';

const ORGANIZER = 'organizer@hacettepe.edu.tr';
const withOrganizer = async (t, options) => {
  const app = await startApp(t, { adminEmails: [ORGANIZER], ...options });
  return { app, admin: await participant(app, ORGANIZER) };
};

/** Minimal RFC 4180 reader, so the test checks what a spreadsheet would see. */
function parseCsv(text) {
  const rows = [[]];
  let cell = '';
  let quoted = false;
  const body = text.replace(/^\ufeff/, '');
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i];
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); } else cell += c;
  }
  rows.pop();
  return rows;
}

test('every organizer address is closed to visitors and participants', async (t) => {
  const { app } = await withOrganizer(t);
  const user = await participant(app, 'a@example.org');
  await user.post('/api/registration', { category: 'Industry' });
  const calls = [
    ['GET', '/api/admin/summary'], ['GET', '/api/admin/registrations'], ['GET', '/api/admin/abstracts'],
    ['PATCH', '/api/admin/registrations/1', { status: 'confirmed', note: '' }], ['PATCH', '/api/admin/abstracts/1', { status: 'accepted', note: '' }],
    ['GET', '/api/admin/abstracts/1/file'], ['GET', '/api/admin/export/registrations.csv'], ['GET', '/api/admin/export/registrations.json'],
    ['GET', '/api/admin/export/abstracts.csv'], ['GET', '/api/admin/export/abstracts.json'],
  ];
  for (const [method, path, body] of calls) {
    assert.equal((await app.client().request(method, path, body)).status, 401, path);
    assert.equal((await user.request(method, path, body)).status, 403, path);
  }
  assert.equal((await user.get('/api/registration')).data.registration.status, 'registered');
});

test('organizer access needs a confirmed address and cannot be claimed at sign-up', async (t) => {
  const app = await startApp(t, { adminEmails: [ORGANIZER] });
  const impostor = app.client();
  const { data } = await impostor.register(ORGANIZER);
  assert.equal(data.user.isAdmin, false);
  assert.equal((await impostor.get('/api/admin/summary')).status, 403);
  const claimed = await participant(app, 'b@example.org', { role: 'admin', isAdmin: true });
  assert.equal((await claimed.get('/api/admin/summary')).status, 403);
  await impostor.post('/api/auth/verify-email/confirm', { code: data.verification.devPreviewCode });
  assert.equal((await impostor.get('/api/admin/summary')).status, 200);
});

test('list, search, filter and update registrations', async (t) => {
  const { app, admin } = await withOrganizer(t);
  const user = await participant(app, 'can@example.org', { fullName: 'Can Öztürk', affiliation: 'İTÜ' });
  await user.post('/api/registration', { category: 'Industry' });
  const second = await participant(app, 'eva@example.org', { fullName: 'Eva Novak' });
  await second.post('/api/registration', { category: 'Student / PhD' });

  const list = (query) => admin.get(`/api/admin/registrations?${new URLSearchParams(query)}`).then((r) => r.data);
  assert.equal((await list({})).total, 2);
  for (const q of ['ozturk', 'ÖZTÜRK', 'itü', 'can@']) assert.equal((await list({ q })).total, 1, q);
  assert.equal((await list({ q: '%' })).total, 0, 'wildcards are plain text');
  assert.equal((await list({ category: 'Industry' })).rows[0].fullName, 'Can Öztürk');
  assert.equal((await list({ status: 'confirmed' })).total, 0);

  const { id } = (await list({ q: 'ozturk' })).rows[0];
  assert.equal((await admin.patch(`/api/admin/registrations/${id}`, { status: 'confirmed', note: 'Bank transfer seen' })).status, 200);
  const seen = (await user.get('/api/registration')).data.registration;
  assert.equal(seen.status, 'confirmed');
  assert.equal(seen.adminNote, 'Bank transfer seen');
  assert.equal((await admin.patch(`/api/admin/registrations/${id}`, { status: 'paid', note: '' })).status, 400);
  assert.equal((await admin.patch('/api/admin/registrations/999', { status: 'confirmed', note: '' })).status, 404);
  assert.equal((await admin.request('PATCH', `/api/admin/registrations/${id}`, { status: 'registered' }, { 'X-CSRF-Token': '' })).status, 403);
  assert.ok(app.db.prepare('SELECT * FROM admin_audit').all().some((row) => row.admin_email === ORGANIZER), 'changes are logged');
});

test('review abstracts: drafts stay private, decisions and notes reach the author', async (t) => {
  const { app, admin } = await withOrganizer(t);
  const user = await participant(app, 'a@example.org');
  const { id } = (await user.post('/api/abstracts', abstractInput())).data;
  await user.upload(id, 'özet.pdf', PDF);
  const draft = (await user.post('/api/abstracts', abstractInput({ status: 'draft', title: 'Secret draft' }))).data.id;

  const list = (await admin.get('/api/admin/abstracts')).data;
  assert.equal(list.total, 1);
  assert.equal(list.rows[0].id, id);
  assert.equal((await admin.patch(`/api/admin/abstracts/${draft}`, { status: 'accepted', note: '' })).status, 404);
  assert.ok(!(await admin.get('/api/admin/export/abstracts.csv')).text.includes('Secret draft'));
  assert.equal((await admin.get('/api/admin/abstracts?track=07%20%C2%B7%20Green%20Economy')).data.total, 0);
  assert.deepEqual((await admin.get(`/api/admin/abstracts/${id}/file`)).bytes, PDF);

  for (const status of ['draft', 'withdrawn', 'nonsense']) {
    assert.equal((await admin.patch(`/api/admin/abstracts/${id}`, { status, note: '' })).status, 400, status);
  }
  assert.equal((await admin.patch(`/api/admin/abstracts/${id}`, { status: 'under-review', note: 'With reviewer 2' })).status, 200);
  const mine = (await user.get(`/api/abstracts/${id}`)).data.abstract;
  assert.equal(mine.status, 'under-review');
  assert.equal(mine.reviewNote, 'With reviewer 2');

  await user.delete(`/api/abstracts/${id}`);
  assert.equal((await admin.patch(`/api/admin/abstracts/${id}`, { status: 'accepted', note: '' })).status, 409, 'withdrawn by the author');
});

test('CSV and JSON exports are complete, filtered, and safe to open in a spreadsheet', async (t) => {
  const { app, admin } = await withOrganizer(t);
  const evil = await participant(app, 'evil@example.org', { fullName: '=HYPERLINK("http://example.org")' });
  await evil.post('/api/registration', { category: 'Industry', affiliation: '@SUM(A1)', notes: '+cmd|calc' });
  await evil.post('/api/abstracts', abstractInput({ title: '-2+3 "quoted", with comma', body: `${abstractInput().body}\nSecond line` }));
  const plain = await participant(app, 'plain@example.org', { fullName: 'Şule Işık' });
  await plain.post('/api/registration', { category: 'Student / PhD' });

  const res = await admin.get('/api/admin/export/registrations.csv');
  assert.match(res.headers.get('content-disposition'), /^attachment; filename="gc27-registrations-/);
  assert.ok(res.text.length && res.bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), 'Excel reads it as UTF-8');
  const rows = parseCsv(res.text);
  assert.equal(rows.length, 3);
  assert.ok(rows.every((row) => row.length === rows[0].length));
  assert.ok(rows.flat().includes('Şule Işık'));
  for (const table of [rows, parseCsv((await admin.get('/api/admin/export/abstracts.csv')).text)]) {
    for (const cell of table.flat()) assert.doesNotMatch(cell, /^\s*[=+\-@]/, cell);
  }
  assert.equal(parseCsv((await admin.get('/api/admin/export/registrations.csv?category=Industry')).text).length, 2);

  const json = JSON.parse((await admin.get('/api/admin/export/registrations.json')).text);
  assert.ok(JSON.stringify(json).includes('Şule Işık'));
});

test('formula neutralizing covers the known starting characters', () => {
  for (const value of ['=1', '+1', '-1', '@A1', '\t=1', '\r=1', '  =1', '＝1', '|x', '%x']) assert.match(csvCell(value), /^"?'/, JSON.stringify(value));
  assert.equal(csvCell('Hacettepe University'), 'Hacettepe University');
  assert.equal(csvCell(12), '12');
});

test('lists are paged and a bad page number is harmless', async (t) => {
  const { app, admin } = await withOrganizer(t);
  const addUser = app.db.prepare("INSERT INTO users (full_name, email, affiliation, password_hash) VALUES (?, ?, 'X', 'x')");
  const addReg = app.db.prepare("INSERT INTO registrations (user_id, category, reference_code, created_at) VALUES (?, 'Industry', ?, datetime('now'))");
  for (let i = 0; i < 30; i += 1) addReg.run(addUser.run(`Person ${i}`, `p${i}@example.org`).lastInsertRowid, `GC27-R-${i}`);
  const first = (await admin.get('/api/admin/registrations')).data;
  assert.deepEqual([first.rows.length, first.total, first.pages], [25, 30, 2]);
  const second = (await admin.get('/api/admin/registrations?page=2')).data;
  assert.equal(second.rows.length, 5);
  assert.equal(new Set([...first.rows, ...second.rows].map((row) => row.id)).size, 30);
  for (const page of ['-1', 'abc', '1;DROP TABLE users']) assert.equal((await admin.get(`/api/admin/registrations?page=${encodeURIComponent(page)}`)).status, 400, page);
  assert.equal((await admin.get('/api/admin/registrations?page=9999')).data.page, 2, 'past the end shows the last page');
});
