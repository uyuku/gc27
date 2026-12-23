// Both editions are really built here, into temporary folders.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { ROOT_DIR } from '../server/config.mjs';
import * as conference from '../src/data/conference.js';
import * as rules from '../src/data/rules.js';
import { formLink, inspectForm } from '../src/lib/googleForms.js';
import { tempDir } from './helpers.mjs';

function build(outDir, mode, env = {}) {
  return spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', mode], {
    cwd: ROOT_DIR, encoding: 'utf8', env: { ...process.env, VITE_APP_MODE: '', GC27_FORMS_CONFIG: '', NO_COLOR: '1', ...env, GC27_OUT_DIR: outDir },
  });
}

function files(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
}

const textOf = (dir) => files(dir).filter((file) => /\.(html|js|css)$/.test(file)).map((file) => readFileSync(file, 'utf8')).join('\n');

const URL_A = 'https://docs.google.com/forms/d/e/1FAIpQLSc-registration/viewform';
const URL_B = 'https://docs.google.com/forms/d/e/1FAIpQLSc-abstract/viewform';
const writeForms = (dir, config) => {
  const file = join(dir, 'forms.mjs');
  writeFileSync(file, `export const GOOGLE_FORMS = ${JSON.stringify(config)};`);
  return file;
};

test('the Google Forms edition contains no account code and works in a sub-folder', () => {
  const dir = tempDir();
  const result = build(join(dir, 'out'), 'google-forms');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout + result.stderr, /registration form has no link yet/);
  const text = textOf(join(dir, 'out'));
  for (const word of ['/api/', 'csrf', 'password', '2fa', 'log in', 'sign in', 'login', 'auth-dialog', 'one-time-code']) {
    assert.ok(!text.toLowerCase().includes(word), `found "${word}"`);
  }
  assert.ok(!existsSync(join(dir, 'out', 'admin.html')));
  assert.doesNotMatch(text, /(?:src|href)="\/(?!\/)|url\(["']?\/(?!\/)/, 'every path is relative');
  assert.match(text, /not open yet/);
});

test('the Google Forms edition uses the links once they are filled in, and refuses broken ones', () => {
  const dir = tempDir();
  const good = writeForms(dir, { registration: { url: URL_A, embed: true, entries: { category: 'entry.11' } }, abstract: { url: URL_B, embed: false, entries: { track: 'entry.22' } } });
  assert.equal(build(join(dir, 'good'), 'google-forms', { GC27_FORMS_CONFIG: good }).status, 0);
  const text = textOf(join(dir, 'good'));
  assert.ok(text.includes(URL_A) && text.includes(URL_B));

  const broken = ['https://docs.google.com/forms/d/abc/edit', 'http://docs.google.com/forms/d/e/abc/viewform', 'https://evil.example/forms/d/e/abc/viewform', 'javascript:alert(1)', 'text'];
  for (const url of broken) assert.equal(inspectForm({ url }).state, 'invalid', url);
  const bad = writeForms(dir, { registration: { url: broken[0] }, abstract: { url: '' } });
  const result = build(join(dir, 'bad'), 'google-forms', { GC27_FORMS_CONFIG: bad });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr + result.stdout, /googleForms\.js, registration: this is the link for editing/);
});

test('the full-stack edition contains both pages, no Google Forms code and no inline scripts', () => {
  const out = join(tempDir(), 'out');
  assert.equal(build(out, 'fullstack').status, 0);
  assert.ok(existsSync(join(out, 'admin.html')));
  assert.ok(!textOf(out).includes('docs.google.com'));
  for (const page of ['index.html', 'admin.html']) {
    const html = readFileSync(join(out, page), 'utf8');
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)|\sstyle=|\son\w+=/i, `${page} obeys the security policy`);
    assert.doesNotMatch(html, /%GC27_|gc27-noscript/, 'placeholders are filled in');
  }
  assert.match(readFileSync(join(out, 'admin.html'), 'utf8'), /noindex/);
});

test('links: pre-filled answers, embedding and copied variants', () => {
  const form = { url: `${URL_A}?usp=sf_link`, entries: { category: 'entry.11' } };
  const link = new URL(formLink(form, { category: 'Student / PhD', unknown: 'x' }, { embedded: true }));
  assert.equal(link.searchParams.get('entry.11'), 'Student / PhD');
  assert.equal(link.searchParams.get('embedded'), 'true');
  assert.equal(link.searchParams.get('usp'), 'pp_url');
  assert.equal(inspectForm({ url: '' }).state, 'unset');
  assert.equal(inspectForm(undefined).state, 'unset');
  assert.deepEqual([inspectForm({ url: 'https://forms.gle/abc' }).state, inspectForm({ url: 'https://forms.gle/abc' }).embed], ['ready', false]);
  assert.equal(inspectForm({ url: 'https://docs.google.com/a/hacettepe.edu.tr/forms/d/e/abc/viewform' }).state, 'ready');
  assert.equal(inspectForm({ url: URL_A, entries: { category: 'Category' } }).state, 'invalid');
  assert.equal(formLink({ url: '' }), '');
});

test('the Apps Script is current, and creates two complete forms against a stand-in for Google', () => {
  const check = spawnSync(process.execPath, ['scripts/build_apps_script.mjs', '--check'], { cwd: ROOT_DIR, encoding: 'utf8' });
  assert.equal(check.status, 0, check.stderr);

  // Only methods in Google's published reference exist here; anything else throws.
  let nextId = 100;
  const forms = [];
  const chain = (target, names) => {
    for (const name of names) target[name] = (...args) => { (target.calls ??= {})[name] = args; return target; };
    return target;
  };
  const validation = (names) => () => {
    const made = chain({}, ['setHelpText', ...names]);
    made.build = () => made.calls;
    return made;
  };
  const question = (type, extra = []) => {
    const item = chain({ type, id: nextId += 1 }, ['setTitle', 'setHelpText', 'setRequired', ...extra]);
    item.createResponse = (value) => { assert.ok(item.calls.setChoiceValues[0].includes(value)); return { item, value }; };
    return item;
  };
  const strict = (object, label) => new Proxy(object, {
    get(target, key) {
      if (typeof key === 'string' && !(key in target)) throw new Error(`${label}.${key} is not a Google method`);
      return target[key];
    },
  });
  const FormApp = {
    Alignment: { CENTER: 'CENTER' },
    DestinationType: { SPREADSHEET: 'SPREADSHEET' },
    createTextValidation: validation(['requireTextIsEmail']),
    createParagraphTextValidation: validation(['requireTextMatchesPattern', 'requireTextLengthLessThanOrEqualTo']),
    create(title) {
      const n = forms.length + 1;
      const form = chain({ title, items: [] }, ['setDescription', 'setConfirmationMessage', 'setAllowResponseEdits', 'setPublishingSummary', 'setShowLinkToRespondAgain', 'setDestination', 'setPublished']);
      const add = (name, type, extra) => { form[name] = () => { const item = question(type, extra); form.items.push(item); return item; }; };
      add('addTextItem', 'text', ['setValidation']);
      add('addParagraphTextItem', 'paragraph', ['setValidation']);
      add('addMultipleChoiceItem', 'choice', ['setChoiceValues']);
      add('addListItem', 'list', ['setChoiceValues']);
      add('addSectionHeaderItem', 'header');
      add('addImageItem', 'image', ['setImage', 'setAlignment', 'setWidth']);
      form.supportsAdvancedResponderPermissions = () => true;
      form.getPublishedUrl = () => `https://docs.google.com/forms/d/e/form-${n}/viewform`;
      form.getEditUrl = () => `https://docs.google.com/forms/d/form-${n}/edit`;
      form.createResponse = () => ({
        withItemResponse: ({ item, value }) => ({ toPrefilledUrl: () => `https://docs.google.com/forms/d/e/form-${n}/viewform?usp=pp_url&entry.${item.id}=${encodeURIComponent(value)}` }),
      });
      forms.push(form);
      return strict(form, 'Form');
    },
  };
  const store = new Map();
  const logs = [];
  const context = vm.createContext({
    FormApp: strict(FormApp, 'FormApp'),
    SpreadsheetApp: { create: (name) => ({ getId: () => name, getUrl: () => `https://docs.google.com/spreadsheets/d/${encodeURIComponent(name)}` }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (key) => store.get(key) ?? null, setProperty: (key, value) => store.set(key, value), deleteProperty: (key) => store.delete(key) }) },
    Utilities: { base64Decode: (text) => Buffer.from(text, 'base64'), newBlob: (bytes, type, name) => ({ bytes, type, name }) },
    Logger: { log: (text) => logs.push(text) },
  });
  vm.runInContext(readFileSync(join(ROOT_DIR, 'scripts/create_google_forms.gs'), 'utf8'), context);
  context.createGoogleForms();
  context.createGoogleForms();
  assert.equal(forms.length, 2, 'a second run does not create duplicates');

  const [registration, abstracts] = forms;
  const item = (form, title) => form.items.find((entry) => entry.calls.setTitle?.[0] === title);
  const values = (list) => JSON.parse(JSON.stringify(list));
  assert.deepEqual(values(item(registration, 'Registration category').calls.setChoiceValues[0]), conference.ALL_REGISTRATION_CATEGORIES);
  assert.deepEqual(values(item(registration, 'Dietary requirement').calls.setChoiceValues[0]), conference.DIETARY_OPTIONS);
  assert.ok(item(registration, 'University or institution') && item(registration, 'Email address'));
  assert.deepEqual(values(item(abstracts, 'Focus track').calls.setChoiceValues[0]), conference.FOCUS_TRACKS.map((track) => track.value));
  assert.deepEqual(values(item(abstracts, 'Presentation format').calls.setChoiceValues[0]), conference.PRESENTATION_FORMATS);
  for (const form of forms) {
    assert.equal(form.items[0].calls.setImage[0].bytes.subarray(1, 4).toString(), 'PNG');
    assert.equal(form.calls.setPublished[0], true);
  }

  const pattern = new RegExp(item(abstracts, 'Abstract text').calls.setValidation[0].requireTextMatchesPattern[0]);
  const words = (count, gap = ' ') => Array(count).fill('çözücü,').join(gap);
  assert.deepEqual([9, 10, 300, 301].map((count) => pattern.test(words(count))), [false, true, true, false]);
  assert.ok(pattern.test(`${words(150)}\n\n${words(150)}`));

  // The printed block is valid configuration for this website.
  const block = logs[0].match(/export const GOOGLE_FORMS = \{[\s\S]*?\n\};/)[0];
  const config = vm.runInNewContext(`${block.replace('export const GOOGLE_FORMS =', '(').replace(/;$/, ')')}`);
  assert.equal(inspectForm(config.registration).state, 'ready');
  assert.equal(new URL(formLink(config.abstract, { track: conference.FOCUS_TRACKS[2].value })).searchParams.get(config.abstract.entries.track), '03 · Biomass & Wastes as Resources');
});

test('conference data is complete and never shows an unconfirmed fee', () => {
  assert.equal(conference.FOCUS_TRACKS.length, 7);
  assert.deepEqual(conference.IMPORTANT_DATES.map((date) => date.iso), [...conference.IMPORTANT_DATES.map((date) => date.iso)].sort());
  assert.deepEqual(Object.keys(conference.FEE_SCHEDULE.amounts).sort(), [...conference.ALL_REGISTRATION_CATEGORIES].sort());
  const schedule = structuredClone(conference.FEE_SCHEDULE);
  for (const row of Object.values(schedule.amounts)) for (const tier of schedule.tiers) row[tier.id] = 1250;
  assert.equal(rules.formatFee('Industry', 'standard', schedule), 'To be announced', 'no currency yet');
  schedule.currency = 'EUR';
  assert.equal(rules.formatFee('Industry', 'standard', schedule), 'EUR 1,250');
  schedule.amounts.Industry.standard = null;
  assert.equal(rules.formatFee('Industry', 'early-bird', schedule), 'To be announced', 'never half a price list');
});

test('src/data cannot be left out by an ignore file, and secrets and data can', () => {
  const has = spawnSync('git', ['--version']).status === 0;
  if (has) {
    const repo = tempDir();
    spawnSync('git', ['init', '-q', repo]);
    writeFileSync(join(repo, '.gitignore'), readFileSync(join(ROOT_DIR, '.gitignore')));
    const ignored = (path) => spawnSync('git', ['-C', repo, 'check-ignore', '-q', '--no-index', path]).status === 0;
    for (const path of ['src/data/conference.js', 'src/data/rules.js', '.env.example', 'previews/x.png']) assert.equal(ignored(path), false, path);
    for (const path of ['.env', '.env.local', 'data/gc27.db', 'storage/uploads/x', 'node_modules/x', 'dist-fullstack/index.html']) assert.equal(ignored(path), true, path);
  }
  // .dockerignore patterns start at the project folder, so "data" is not "src/data".
  const docker = readFileSync(join(ROOT_DIR, '.dockerignore'), 'utf8').split(/\r?\n/).filter((line) => line && !line.startsWith('#'));
  assert.ok(docker.includes('!src/data'));
  assert.ok(!docker.some((line) => /^(\*\*\/|src\b)/.test(line)));
  assert.ok(docker.includes('.env') && docker.includes('storage') && docker.includes('data'));
});
