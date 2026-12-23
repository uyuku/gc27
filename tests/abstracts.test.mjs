import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import {
  DOCX, PDF, abstractInput, participant, startApp, tempDir, zip,
} from './helpers.mjs';

test('draft, edit, submit, edit again and withdraw', async (t) => {
  const app = await startApp(t);
  const client = await participant(app, 'a@example.org');

  const draft = await client.post('/api/abstracts', { status: 'draft', track: '03 · Biomass & Wastes as Resources', presentationFormat: 'Flash Talk', title: 'Working title' });
  assert.equal(draft.status, 201);
  const { id, referenceCode } = draft.data;
  assert.equal(draft.data.portal.abstracts[0].submittedAt, null);

  assert.equal((await client.put(`/api/abstracts/${id}`, { status: 'submitted', track: '01 · Green Chemistry', presentationFormat: 'Flash Talk', title: 'Working title' })).status, 400, 'incomplete');
  const submitted = await client.put(`/api/abstracts/${id}`, abstractInput());
  assert.equal(submitted.status, 200);
  assert.equal(submitted.data.referenceCode, referenceCode);

  const read = (await client.get(`/api/abstracts/${id}`)).data.abstract;
  assert.equal(read.status, 'submitted');
  assert.ok(read.submittedAt);
  assert.equal(read.authors, 'Z. Çağlar, M. Yılmaz');

  assert.equal((await client.put(`/api/abstracts/${id}`, abstractInput({ status: 'draft' }))).status, 409);
  assert.equal((await client.put(`/api/abstracts/${id}`, abstractInput({ title: 'A better title' }))).status, 200);

  const withdrawn = await client.delete(`/api/abstracts/${id}`);
  assert.equal(withdrawn.data.portal.abstracts[0].status, 'withdrawn', 'kept on record');
  assert.equal((await client.put(`/api/abstracts/${id}`, abstractInput())).status, 409);
  assert.equal((await client.delete(`/api/abstracts/${id}`)).status, 409);

  const other = (await client.post('/api/abstracts', abstractInput({ status: 'draft' }))).data.id;
  assert.equal((await client.delete(`/api/abstracts/${other}`)).status, 200);
  assert.equal((await client.get(`/api/abstracts/${other}`)).status, 404, 'a draft is really deleted');
});

test('authors cannot change or withdraw a decision', async (t) => {
  const app = await startApp(t);
  const client = await participant(app, 'a@example.org');
  const { id } = (await client.post('/api/abstracts', abstractInput())).data;
  for (const status of ['under-review', 'accepted', 'rejected']) {
    app.db.prepare('UPDATE abstracts SET status = ?').run(status);
    assert.equal((await client.put(`/api/abstracts/${id}`, abstractInput())).status, 409, status);
    assert.equal((await client.upload(id, 'late.pdf', PDF)).status, 409, status);
  }
  assert.equal((await client.delete(`/api/abstracts/${id}`)).status, 409, 'rejected stays rejected');
});

test('nobody can read, change, delete or download another person\'s abstract', async (t) => {
  const app = await startApp(t);
  const owner = await participant(app, 'owner@example.org');
  const other = await participant(app, 'other@example.org');
  const { id } = (await owner.post('/api/abstracts', abstractInput())).data;
  await owner.upload(id, 'mine.pdf', PDF);

  const attempts = (client) => [
    client.get(`/api/abstracts/${id}`), client.put(`/api/abstracts/${id}`, abstractInput({ title: 'Hijacked title' })),
    client.delete(`/api/abstracts/${id}`), client.get(`/api/abstracts/${id}/file`),
    client.upload(id, 'evil.pdf', PDF), client.delete(`/api/abstracts/${id}/file`),
  ];
  for (const res of await Promise.all(attempts(other))) assert.equal(res.status, 404);
  for (const res of await Promise.all(attempts(app.client()))) assert.equal(res.status, 401);
  assert.equal((await other.get('/api/abstracts')).data.abstracts.length, 0);
  const kept = (await owner.get(`/api/abstracts/${id}`)).data.abstract;
  assert.equal(kept.title, abstractInput().title);
  assert.equal(kept.file.name, 'mine.pdf');
});

test('limits: words, lengths, track, format, status and number of abstracts', async (t) => {
  const app = await startApp(t);
  const client = await participant(app, 'a@example.org');
  const words = (count) => Array(count).fill('word').join(' ');
  const bad = [
    { body: words(9) }, { body: words(301) }, { body: 'x'.repeat(6001) }, { title: 'abcd' }, { title: 'x'.repeat(241) },
    { track: '08 · Astrology' }, { presentationFormat: 'Dance' }, { status: 'accepted' }, { authors: '' }, { affiliation: '' },
    { keywords: 'x'.repeat(201) }, { body: { $gt: '' } }, { title: 42 },
  ];
  for (const extra of bad) assert.equal((await client.post('/api/abstracts', abstractInput(extra))).status, 400, JSON.stringify(extra).slice(0, 60));
  for (const count of [10, 300]) assert.equal((await client.post('/api/abstracts', abstractInput({ body: words(count) }))).status, 201);
  for (let i = 0; i < 18; i += 1) await client.post('/api/abstracts', abstractInput());
  assert.equal((await client.post('/api/abstracts', abstractInput())).status, 409);
});

test('submission closes at the end of February 15 in Ankara', async (t) => {
  let time = Date.parse('2027-02-15T20:59:59Z');
  const app = await startApp(t, { now: () => time });
  const client = await participant(app, 'a@example.org');
  const { id } = (await client.post('/api/abstracts', abstractInput())).data;
  time += 1000;
  const late = await client.post('/api/abstracts', abstractInput());
  assert.equal(late.status, 403);
  assert.match(late.data.error, /February 15, 2027/);
  assert.equal((await client.put(`/api/abstracts/${id}`, abstractInput())).status, 403);
  assert.equal((await client.delete(`/api/abstracts/${id}`)).status, 200, 'withdrawing stays possible');
});

test('files: type, size and name are checked, and downloads never open in the page', async (t) => {
  const uploadsDir = tempDir();
  const app = await startApp(t, { uploadsDir });
  const client = await participant(app, 'a@example.org');
  const { id } = (await client.post('/api/abstracts', abstractInput())).data;

  const macro = zip({ '[Content_Types].xml': '', 'word/document.xml': '', 'word/vbaProject.bin': 'x' });
  const refused = [
    ['page.html', Buffer.from('<script>alert(1)</script>'), 415], ['fake.pdf', Buffer.from('<html>'), 415],
    ['fake.docx', PDF, 415], ['sheet.docx', zip({ 'xl/workbook.xml': '' }), 415], ['macro.docx', macro, 415],
    ['old.doc', Buffer.from('d0cf11e0', 'hex'), 415], ['program.pdf.exe', PDF, 415], ['empty.pdf', Buffer.alloc(0), 400],
    ['large.pdf', Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024)]), 413],
  ];
  for (const [name, bytes, status] of refused) assert.equal((await client.upload(id, name, bytes)).status, status, name);
  assert.deepEqual(readdirSync(uploadsDir), [], 'refused files leave nothing behind');

  const tricky = await client.upload(id, '../../server/özet "final"\r\nX: y.pdf', PDF);
  assert.equal(tricky.status, 200);
  const { file } = tricky.data.portal.abstracts[0];
  assert.doesNotMatch(file.name, /[/\\"\r\n]/);
  assert.match(readdirSync(uploadsDir)[0], /^[0-9a-f-]{36}$/, 'stored under a random name');

  const download = await client.get(`/api/abstracts/${id}/file`);
  assert.deepEqual(download.bytes, PDF);
  assert.match(download.headers.get('content-disposition'), /^attachment; filename="[^"]+"; filename\*=UTF-8''/);
  assert.equal(download.headers.get('x-content-type-options'), 'nosniff');
  assert.match(download.headers.get('content-security-policy'), /sandbox/);

  assert.equal((await client.upload(id, 'özet.docx', DOCX)).status, 200);
  assert.equal(readdirSync(uploadsDir).length, 1, 'the old file is replaced');
  assert.equal((await client.delete(`/api/abstracts/${id}/file`)).data.portal.abstracts[0].file, null);
  assert.deepEqual(readdirSync(uploadsDir), []);
  assert.equal((await client.get(`/api/abstracts/${id}/file`)).status, 404);
});
