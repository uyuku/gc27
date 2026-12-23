import { ALL_REGISTRATION_CATEGORIES, FOCUS_TRACKS, PRESENTATION_FORMATS } from '../src/data/conference.js';
import {
  ABSTRACT_STATUSES, REGISTRATION_STATUSES, REVIEW_STATUSES, countWords,
} from '../src/data/rules.js';
import { toCsv } from './csv.mjs';
import { foldText } from './db.mjs';
import { HttpError, attachment, readJson, sendJson } from './http.mjs';
import { ABSTRACT_SELECT, formatAbstract, formatRegistration, sendStoredFile } from './portal.mjs';
import { note } from './validation.mjs';

const PAGE_SIZE = 25;

const REGISTRATION_SELECT = 'SELECT r.*, u.full_name, u.email FROM registrations r JOIN users u ON u.id = r.user_id';
const REVIEW_SELECT = ABSTRACT_SELECT
  .replace('SELECT a.*,', 'SELECT a.*, u.full_name, u.email,')
  .replace('FROM abstracts a', 'FROM abstracts a JOIN users u ON u.id = a.user_id');

const adminRegistration = (row) => ({
  id: row.user_id, fullName: row.full_name, email: row.email, ...formatRegistration(row),
});
const adminAbstract = (row) => ({
  ...formatAbstract(row), wordCount: countWords(row.body), submitterName: row.full_name, submitterEmail: row.email,
});

const REGISTRATION_COLUMNS = [
  ['Reference', (r) => r.referenceCode],
  ['Full name', (r) => r.fullName],
  ['Email', (r) => r.email],
  ['Affiliation', (r) => r.affiliation],
  ['Category', (r) => r.category],
  ['Fee tier', (r) => r.feeTierLabel],
  ['Fee', (r) => r.feeLabel],
  ['Status', (r) => REGISTRATION_STATUSES[r.status] ?? r.status],
  ['Dietary requirement', (r) => r.dietary],
  ['Participant notes', (r) => r.notes],
  ['Organizer note', (r) => r.adminNote],
  ['Registered (UTC)', (r) => r.createdAt],
  ['Updated (UTC)', (r) => r.updatedAt],
];
const ABSTRACT_COLUMNS = [
  ['Reference', (a) => a.referenceCode],
  ['Title', (a) => a.title],
  ['Authors', (a) => a.authors],
  ['Affiliation', (a) => a.affiliation],
  ['Track', (a) => a.track],
  ['Presentation format', (a) => a.presentationFormat],
  ['Keywords', (a) => a.keywords],
  ['Abstract', (a) => a.body],
  ['Words', (a) => a.wordCount],
  ['Status', (a) => ABSTRACT_STATUSES[a.status] ?? a.status],
  ['Note to author', (a) => a.reviewNote],
  ['Submitter', (a) => a.submitterName],
  ['Submitter email', (a) => a.submitterEmail],
  ['File', (a) => a.file?.name],
  ['Submitted (UTC)', (a) => a.submittedAt],
  ['Updated (UTC)', (a) => a.updatedAt],
];

export function createAdmin({ db, config, getAuth }) {
  const sql = {
    registration: db.prepare(`${REGISTRATION_SELECT} WHERE r.user_id = ?`),
    setRegistration: db.prepare("UPDATE registrations SET status = ?, admin_note = ?, updated_at = datetime('now') WHERE user_id = ?"),
    abstract: db.prepare(`${REVIEW_SELECT} WHERE a.id = ? AND a.status <> 'draft'`),
    setAbstract: db.prepare("UPDATE abstracts SET status = ?, review_note = ?, updated_at = datetime('now') WHERE id = ?"),
    file: db.prepare('SELECT * FROM abstract_files WHERE abstract_id = ?'),
    audit: db.prepare('INSERT INTO admin_audit (admin_email, action, target, detail) VALUES (?, ?, ?, ?)'),
    registrationCounts: db.prepare('SELECT status, count(*) AS total FROM registrations GROUP BY status'),
    abstractCounts: db.prepare("SELECT status, count(*) AS total FROM abstracts WHERE status <> 'draft' GROUP BY status"),
  };

  /** Column names are fixed here; only bound values come from the request. */
  function filters(url, { exact, search }) {
    const where = [];
    const params = [];
    for (const [name, [column, allowed]] of Object.entries(exact)) {
      const value = url.searchParams.get(name);
      if (!value) continue;
      if (!allowed.includes(value)) throw new HttpError(400, `Unknown ${name} filter.`);
      where.push(`${column} = ?`);
      params.push(value);
    }
    const terms = foldText((url.searchParams.get('q') || '').slice(0, 200)).split(/\s+/).filter(Boolean).slice(0, 8);
    for (const term of terms) {
      where.push(`(${search.map((column) => `instr(fold_text(${column}), ?) > 0`).join(' OR ')})`);
      params.push(...search.map(() => term));
    }
    return { where, params };
  }

  const registrationFilters = (url) => filters(url, {
    exact: {
      status: ['r.status', Object.keys(REGISTRATION_STATUSES)],
      category: ['r.category', ALL_REGISTRATION_CATEGORIES],
    },
    search: ['u.full_name', 'u.email', 'r.affiliation', 'r.reference_code', 'r.notes'],
  });
  const abstractFilters = (url) => {
    const result = filters(url, {
      exact: {
        status: ['a.status', Object.keys(ABSTRACT_STATUSES)],
        track: ['a.track', FOCUS_TRACKS.map((track) => track.value)],
        format: ['a.presentation_format', PRESENTATION_FORMATS],
      },
      search: ['a.title', 'a.authors', 'a.affiliation', 'a.keywords', 'a.reference_code', 'u.full_name', 'u.email'],
    });
    result.where.push("a.status <> 'draft'"); // drafts belong to their author
    return result;
  };

  function selectAll(base, { where, params }, order) {
    const clause = where.length ? ` WHERE ${where.join(' AND ')}` : '';
    return db.prepare(`${base}${clause} ORDER BY ${order}`).all(...params);
  }

  function selectPage(base, { where, params }, order, url) {
    const requested = Number(url.searchParams.get('page') || 1);
    if (!Number.isSafeInteger(requested) || requested < 1) throw new HttpError(400, 'Unknown page.');
    const clause = where.length ? ` WHERE ${where.join(' AND ')}` : '';
    const { total } = db.prepare(`SELECT count(*) AS total FROM (${base}${clause})`).get(...params);
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(requested, pages);
    const rows = db.prepare(`${base}${clause} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
    return { rows, total, page, pages };
  }

  function pickStatus(body, current, allowed) {
    if (body.status === undefined || body.status === current) return current;
    if (!allowed.includes(body.status)) throw new HttpError(400, 'Please choose a valid status.');
    return body.status;
  }

  function exporter(name, format, base, readFilters, order, toRecord, columns) {
    return (req, res, { url }) => {
      const auth = getAuth().requireAdmin(req);
      const rows = selectAll(base, readFilters(url), order).map(toRecord);
      sql.audit.run(auth.user.email, 'export', `${name}.${format}`, `${rows.length} rows`);
      const now = new Date().toISOString();
      res.writeHead(200, {
        'Content-Type': format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
        'Content-Disposition': attachment(`gc27-${name}-${now.slice(0, 10)}.${format}`),
        'Cache-Control': 'private, no-store',
      });
      res.end(format === 'csv' ? toCsv(columns, rows) : JSON.stringify({ exportedAt: now, count: rows.length, [name]: rows }, null, 2));
    };
  }

  const byStatus = (rows) => Object.fromEntries(rows.map((row) => [row.status, row.total]));

  const routes = {
    'GET /api/admin/summary': (req, res) => {
      getAuth().requireAdmin(req);
      sendJson(res, 200, {
        registrations: byStatus(sql.registrationCounts.all()),
        abstracts: byStatus(sql.abstractCounts.all()),
      });
    },

    'GET /api/admin/registrations': (req, res, { url }) => {
      getAuth().requireAdmin(req);
      const result = selectPage(REGISTRATION_SELECT, registrationFilters(url), 'r.created_at DESC, r.user_id DESC', url);
      sendJson(res, 200, { ...result, rows: result.rows.map(adminRegistration) });
    },

    'PATCH /api/admin/registrations/:id': async (req, res, { id }) => {
      const auth = getAuth().requireAdmin(req);
      const body = await readJson(req);
      const row = sql.registration.get(id);
      if (!row) throw new HttpError(404, 'Registration not found.');
      const status = pickStatus(body, row.status, Object.keys(REGISTRATION_STATUSES));
      sql.setRegistration.run(status, body.note === undefined ? row.admin_note : note(body.note), id);
      sql.audit.run(auth.user.email, 'registration', row.reference_code, `${row.status} -> ${status}`);
      sendJson(res, 200, { registration: adminRegistration(sql.registration.get(id)) });
    },

    'GET /api/admin/abstracts': (req, res, { url }) => {
      getAuth().requireAdmin(req);
      const result = selectPage(REVIEW_SELECT, abstractFilters(url), 'a.id DESC', url);
      sendJson(res, 200, { ...result, rows: result.rows.map(adminAbstract) });
    },

    'PATCH /api/admin/abstracts/:id': async (req, res, { id }) => {
      const auth = getAuth().requireAdmin(req);
      const body = await readJson(req);
      const row = sql.abstract.get(id);
      if (!row) throw new HttpError(404, 'Abstract not found.');
      if (row.status === 'withdrawn' && body.status !== undefined && body.status !== 'withdrawn') {
        throw new HttpError(409, 'The author has withdrawn this abstract.');
      }
      const status = pickStatus(body, row.status, REVIEW_STATUSES);
      sql.setAbstract.run(status, body.note === undefined ? row.review_note : note(body.note), id);
      sql.audit.run(auth.user.email, 'abstract', row.reference_code, `${row.status} -> ${status}`);
      sendJson(res, 200, { abstract: adminAbstract(sql.abstract.get(id)) });
    },

    'GET /api/admin/abstracts/:id/file': async (req, res, { id }) => {
      getAuth().requireAdmin(req);
      const file = sql.abstract.get(id) && sql.file.get(id);
      if (!file) throw new HttpError(404, 'No file is attached to this abstract.');
      await sendStoredFile(res, config.uploadsDir, file);
    },
  };
  for (const format of ['csv', 'json']) {
    routes[`GET /api/admin/export/registrations.${format}`] = exporter(
      'registrations', format, REGISTRATION_SELECT, registrationFilters, 'r.created_at, r.user_id', adminRegistration, REGISTRATION_COLUMNS,
    );
    routes[`GET /api/admin/export/abstracts.${format}`] = exporter(
      'abstracts', format, REVIEW_SELECT, abstractFilters, 'a.track, a.id', adminAbstract, ABSTRACT_COLUMNS,
    );
  }

  return { routes };
}
