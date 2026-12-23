import assert from 'node:assert/strict';
import test from 'node:test';
import { DIETARY_OPTIONS, REGISTRATION_CATEGORIES } from '../src/data/conference.js';
import { participant, startApp } from './helpers.mjs';

test('create, read, change and cancel a registration', async (t) => {
  const app = await startApp(t);
  const client = await participant(app, 'a@example.org');
  assert.equal((await client.get('/api/registration')).data.registration, null);
  assert.equal((await client.get('/api/registration/confirmation')).status, 404);

  const created = await client.post('/api/registration', { category: 'Student / PhD', dietary: 'Vegan', notes: 'Arriving on the 27th' });
  const { registration } = created.data.portal;
  assert.match(registration.referenceCode, /^GC27-R-[A-F0-9]{6}$/);
  assert.equal(registration.status, 'registered');
  assert.equal(registration.affiliation, 'Ankara University', 'taken from the account when left out');
  assert.equal(registration.feeLabel, 'To be announced', 'no price is invented');

  const changed = (await client.post('/api/registration', { category: 'Industry', affiliation: 'ODTÜ' })).data.portal.registration;
  assert.equal(changed.referenceCode, registration.referenceCode, 'the reference stays');
  assert.equal(changed.category, 'Industry');
  assert.equal(changed.affiliation, 'ODTÜ');

  const page = await client.get('/api/registration/confirmation');
  assert.equal(page.status, 200);
  assert.ok(page.text.includes(registration.referenceCode));
  assert.ok(page.text.includes('not a payment receipt'));

  assert.equal((await client.delete('/api/registration')).data.portal.registration.status, 'cancelled');
  assert.equal((await client.delete('/api/registration')).status, 404);
  const again = (await client.post('/api/registration', { category: 'Student / PhD' })).data.portal.registration;
  assert.equal(again.status, 'registered');
  assert.equal(again.referenceCode, registration.referenceCode);
});

test('every category and dietary option in conference.js is accepted, anything else is not', async (t) => {
  const app = await startApp(t);
  const client = await participant(app, 'a@example.org');
  for (const category of REGISTRATION_CATEGORIES) assert.equal((await client.post('/api/registration', { category })).status, 200);
  for (const dietary of DIETARY_OPTIONS) assert.equal((await client.post('/api/registration', { category: 'Industry', dietary })).status, 200);
  for (const bad of [{}, { category: 'VIP' }, { category: ['Industry'] }, { category: 'Industry', dietary: 'Anything' }, { category: 'Industry', notes: 'x'.repeat(301) }]) {
    assert.equal((await client.post('/api/registration', bad)).status, 400, JSON.stringify(bad));
  }
});

test('the fee tier follows the date in Ankara and stays with the registration', async (t) => {
  let time = Date.parse('2027-05-15T20:59:59Z'); // 23:59:59 in Ankara
  const app = await startApp(t, { now: () => time });
  const early = await participant(app, 'early@example.org');
  const late = await participant(app, 'late@example.org');
  assert.equal((await early.post('/api/registration', { category: 'Industry' })).data.portal.registration.feeTier, 'early-bird');

  time += 1000; // midnight in Ankara
  assert.equal((await late.post('/api/registration', { category: 'Industry' })).data.portal.registration.feeTier, 'standard');
  assert.equal((await early.post('/api/registration', { category: 'Industry', notes: 'edited' })).data.portal.registration.feeTier, 'early-bird');

  time = Date.parse('2027-06-30T21:00:00Z');
  const closed = await participant(app, 'closed@example.org');
  await early.login('early@example.org'); // the earlier session has expired by now
  assert.equal((await closed.post('/api/registration', { category: 'Industry' })).status, 403);
  assert.equal((await early.post('/api/registration', { category: 'Industry', dietary: 'Halal' })).status, 200, 'details can still be corrected');
});

test('the category is locked once the organizers have acted', async (t) => {
  const app = await startApp(t);
  const client = await participant(app, 'a@example.org');
  await client.post('/api/registration', { category: 'Industry' });
  app.db.prepare("UPDATE registrations SET status = 'confirmed'").run();
  assert.equal((await client.post('/api/registration', { category: 'Student / PhD' })).status, 409);
  const kept = await client.post('/api/registration', { category: 'Industry', dietary: 'Vegan' });
  assert.equal(kept.data.portal.registration.status, 'confirmed');
});

test('simultaneous first registrations leave exactly one', async (t) => {
  const app = await startApp(t);
  const client = await participant(app, 'a@example.org');
  const results = await Promise.all(Array.from({ length: 8 }, () => client.post('/api/registration', { category: 'Industry' })));
  assert.ok(results.every((r) => r.status === 200), results.map((r) => r.status).join());
  assert.equal(app.db.prepare('SELECT count(*) AS n FROM registrations').get().n, 1);
});
