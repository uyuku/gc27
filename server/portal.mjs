import { createReadStream } from 'node:fs';
import { basename, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { CONFERENCE_META, HACETTEPE_MEMBER_CATEGORY, importantDate } from '../src/data/conference.js';
import {
  AUTHOR_EDITABLE_STATUSES, REGISTRATION_STATUSES, feeTierAt, feeTierLabel, formatFee, isAbstractOpen, isRegistrationOpen,
} from '../src/data/rules.js';
import { isUniqueViolation, transaction } from './db.mjs';
import { HttpError, attachment, readJson, sendJson } from './http.mjs';
import { discardUpload, receiveUpload } from './uploads.mjs';
import * as check from './validation.mjs';

const MAX_ABSTRACTS_PER_ACCOUNT = 20; // a guard against scripts, far above normal use

export function formatAbstract(row) {
  return {
    id: row.id,
    referenceCode: row.reference_code,
    track: row.track,
    presentationFormat: row.presentation_format,
    title: row.title,
    authors: row.authors,
    affiliation: row.affiliation,
    keywords: row.keywords,
    body: row.body,
    status: row.status,
    reviewNote: row.review_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    submittedAt: row.submitted_at,
    file: row.file_name ? { name: row.file_name, size: row.file_size, sha256: row.file_sha256, uploadedAt: row.file_uploaded_at } : null,
  };
}

export function formatRegistration(row) {
  return {
    referenceCode: row.reference_code,
    category: row.category,
    affiliation: row.affiliation,
    dietary: row.dietary,
    notes: row.notes,
    status: row.status,
    adminNote: row.admin_note,
    feeTier: row.fee_tier,
    feeTierLabel: feeTierLabel(row.fee_tier),
    feeLabel: formatFee(row.category, row.fee_tier),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const ABSTRACT_SELECT = `
  SELECT a.*, f.original_name AS file_name, f.size AS file_size, f.sha256 AS file_sha256, f.uploaded_at AS file_uploaded_at
  FROM abstracts a LEFT JOIN abstract_files f ON f.abstract_id = a.id`;

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Retry the rare case of two identical random reference codes. */
export function withReference(prefix, insert) {
  for (let attempt = 0; ; attempt += 1) {
    const code = check.referenceCode(prefix);
    try {
      insert(code);
      return code;
    } catch (err) {
      if (attempt >= 5 || !isUniqueViolation(err, 'reference_code')) throw err;
    }
  }
}

export async function sendStoredFile(res, uploadsDir, file) {
  const stream = createReadStream(join(uploadsDir, basename(file.storage_name)));
  await new Promise((resolve, reject) => stream.once('open', resolve).once('error', reject))
    .catch(() => { throw new HttpError(404, 'The stored file is missing. Please contact the organizers.'); });
  res.writeHead(200, {
    'Content-Type': file.mime,
    'Content-Length': file.size,
    'Content-Disposition': attachment(file.original_name),
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'private, no-store',
  });
  await pipeline(stream, res).catch(() => res.destroy());
}

export function createPortal({ db, mailer, config, limit, now, log, getAuth }) {
  const sql = {
    abstracts: db.prepare(`${ABSTRACT_SELECT} WHERE a.user_id = ? ORDER BY a.id DESC`),
    abstract: db.prepare(`${ABSTRACT_SELECT} WHERE a.id = ? AND a.user_id = ?`),
    countAbstracts: db.prepare("SELECT count(*) AS total FROM abstracts WHERE user_id = ? AND status <> 'withdrawn'"),
    insertAbstract: db.prepare(`
      INSERT INTO abstracts (user_id, reference_code, track, presentation_format, title, authors, affiliation, keywords, body, status, updated_at, submitted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), CASE WHEN ? = 'submitted' THEN datetime('now') END)`),
    updateAbstract: db.prepare(`
      UPDATE abstracts SET track = ?, presentation_format = ?, title = ?, authors = ?, affiliation = ?, keywords = ?, body = ?,
        status = ?, updated_at = datetime('now'),
        submitted_at = CASE WHEN ? = 'submitted' THEN coalesce(submitted_at, datetime('now')) END
      WHERE id = ? AND user_id = ? AND status IN ('draft', 'submitted')`),
    deleteAbstract: db.prepare('DELETE FROM abstracts WHERE id = ? AND user_id = ?'),
    withdrawAbstract: db.prepare("UPDATE abstracts SET status = 'withdrawn', updated_at = datetime('now') WHERE id = ? AND user_id = ?"),
    touchAbstract: db.prepare("UPDATE abstracts SET updated_at = datetime('now') WHERE id = ?"),
    file: db.prepare('SELECT * FROM abstract_files WHERE abstract_id = ?'),
    saveFile: db.prepare(`
      INSERT INTO abstract_files (abstract_id, storage_name, original_name, mime, size, sha256) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(abstract_id) DO UPDATE SET storage_name = excluded.storage_name, original_name = excluded.original_name,
        mime = excluded.mime, size = excluded.size, sha256 = excluded.sha256, uploaded_at = datetime('now')`),
    dropFile: db.prepare('DELETE FROM abstract_files WHERE abstract_id = ?'),
    registration: db.prepare('SELECT * FROM registrations WHERE user_id = ?'),
    insertRegistration: db.prepare(`
      INSERT INTO registrations (user_id, reference_code, category, affiliation, dietary, notes, fee_tier, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'registered', datetime('now'), datetime('now'))`),
    updateRegistration: db.prepare(`
      UPDATE registrations SET category = ?, affiliation = ?, dietary = ?, notes = ?, fee_tier = ?, status = ?, updated_at = datetime('now')
      WHERE user_id = ?`),
    cancelRegistration: db.prepare("UPDATE registrations SET status = 'cancelled', updated_at = datetime('now') WHERE user_id = ?"),
  };

  function portalState(auth) {
    const registration = sql.registration.get(auth.user.id);
    return {
      authenticated: true,
      csrfToken: auth.csrfToken,
      mailerMode: mailer.mode,
      user: auth.user,
      registration: registration ? formatRegistration(registration) : null,
      abstracts: sql.abstracts.all(auth.user.id).map(formatAbstract),
    };
  }

  /** The confirmation mail is a courtesy: a mail outage must not undo a saved record. */
  function notify(promise, what) {
    promise.catch((err) => log(`Could not send the ${what} confirmation: ${err.message}`));
  }

  function assertAbstractsOpen() {
    if (!isAbstractOpen(now())) {
      throw new HttpError(403, `Abstract submission closed on ${importantDate('abstract').dateLabel}.`);
    }
  }

  function ownAbstract(auth, id) {
    const row = sql.abstract.get(id, auth.user.id);
    if (!row) throw new HttpError(404, 'Abstract not found.'); // same answer for "not yours"
    return row;
  }

  function editableAbstract(auth, id) {
    const row = ownAbstract(auth, id);
    if (!AUTHOR_EDITABLE_STATUSES.includes(row.status)) {
      throw new HttpError(409, 'This abstract can no longer be changed. Please contact the organizers.');
    }
    assertAbstractsOpen();
    return row;
  }

  const routes = {
    'GET /api/abstracts': (req, res) => {
      sendJson(res, 200, { abstracts: portalState(getAuth().requireUser(req)).abstracts });
    },

    'POST /api/abstracts': async (req, res) => {
      const auth = getAuth().requireUser(req, { verified: true });
      assertAbstractsOpen();
      limit('abstract', auth.user.id, 60, 15);
      const data = check.abstract(await readJson(req));
      if (sql.countAbstracts.get(auth.user.id).total >= MAX_ABSTRACTS_PER_ACCOUNT) {
        throw new HttpError(409, `An account can hold up to ${MAX_ABSTRACTS_PER_ACCOUNT} abstracts. Please contact the organizers.`);
      }
      const referenceCode = withReference('GC27', (code) => sql.insertAbstract.run(
        auth.user.id, code, data.track, data.presentationFormat, data.title, data.authors,
        data.affiliation, data.keywords, data.body, data.status, data.status,
      ));
      const portal = portalState(auth);
      const saved = portal.abstracts.find((item) => item.referenceCode === referenceCode);
      if (data.status === 'submitted') {
        notify(mailer.sendAbstractReceived({ to: auth.user.email, fullName: auth.user.fullName, abstract: saved }), 'abstract');
      }
      sendJson(res, 201, { id: saved.id, referenceCode, portal });
    },

    'GET /api/abstracts/:id': (req, res, { id }) => {
      sendJson(res, 200, { abstract: formatAbstract(ownAbstract(getAuth().requireUser(req), id)) });
    },

    'PUT /api/abstracts/:id': async (req, res, { id }) => {
      const auth = getAuth().requireUser(req, { verified: true });
      editableAbstract(auth, id);
      limit('abstract', auth.user.id, 60, 15);
      const data = check.abstract(await readJson(req));
      const before = editableAbstract(auth, id); // review may have started while the body arrived
      if (before.status === 'submitted' && data.status === 'draft') {
        throw new HttpError(409, 'This abstract has already been submitted. Save your changes, or withdraw it.');
      }
      sql.updateAbstract.run(
        data.track, data.presentationFormat, data.title, data.authors, data.affiliation, data.keywords, data.body,
        data.status, data.status, id, auth.user.id,
      );
      const portal = portalState(auth);
      const saved = portal.abstracts.find((item) => item.id === id);
      if (before.status === 'draft' && data.status === 'submitted') {
        notify(mailer.sendAbstractReceived({ to: auth.user.email, fullName: auth.user.fullName, abstract: saved }), 'abstract');
      }
      sendJson(res, 200, { id, referenceCode: saved.referenceCode, portal });
    },

    /** A draft disappears; anything the committee has seen stays on record as withdrawn. */
    'DELETE /api/abstracts/:id': async (req, res, { id }) => {
      const auth = getAuth().requireUser(req);
      const row = ownAbstract(auth, id);
      if (row.status === 'draft') {
        const file = sql.file.get(id);
        sql.deleteAbstract.run(id, auth.user.id);
        await discardUpload(config.uploadsDir, file?.storage_name);
      } else if (['rejected', 'withdrawn'].includes(row.status)) {
        throw new HttpError(409, 'This abstract is already closed.'); // keep the committee's decision on record
      } else {
        sql.withdrawAbstract.run(id, auth.user.id);
      }
      sendJson(res, 200, { portal: portalState(auth) });
    },

    'GET /api/abstracts/:id/file': async (req, res, { id }) => {
      ownAbstract(getAuth().requireUser(req), id);
      const file = sql.file.get(id);
      if (!file) throw new HttpError(404, 'No file is attached to this abstract.');
      await sendStoredFile(res, config.uploadsDir, file);
    },

    'PUT /api/abstracts/:id/file': async (req, res, { id }) => {
      const auth = getAuth().requireUser(req, { verified: true });
      editableAbstract(auth, id);
      limit('upload', auth.user.id, 20, 15);
      const upload = await receiveUpload(req, config.uploadsDir);
      let previous;
      try {
        previous = transaction(db, () => {
          editableAbstract(auth, id);
          const old = sql.file.get(id);
          sql.saveFile.run(id, upload.storageName, upload.originalName, upload.mime, upload.size, upload.sha256);
          sql.touchAbstract.run(id);
          return old;
        });
      } catch (err) {
        await discardUpload(config.uploadsDir, upload.storageName);
        throw err;
      }
      await discardUpload(config.uploadsDir, previous?.storage_name);
      sendJson(res, 200, { portal: portalState(auth) });
    },

    'DELETE /api/abstracts/:id/file': async (req, res, { id }) => {
      const auth = getAuth().requireUser(req);
      editableAbstract(auth, id);
      const file = sql.file.get(id);
      if (!file) throw new HttpError(404, 'No file is attached to this abstract.');
      sql.dropFile.run(id);
      sql.touchAbstract.run(id);
      await discardUpload(config.uploadsDir, file.storage_name);
      sendJson(res, 200, { portal: portalState(auth) });
    },

    'GET /api/registration': (req, res) => {
      sendJson(res, 200, { registration: portalState(getAuth().requireUser(req)).registration });
    },

    'POST /api/registration': async (req, res) => {
      const auth = getAuth().requireUser(req, { verified: true });
      limit('registration', auth.user.id, 60, 15);
      const data = check.registration(await readJson(req), auth.user.affiliation);
      if (data.category === HACETTEPE_MEMBER_CATEGORY && !auth.user.isHacettepe) {
        throw new HttpError(403, 'Hacettepe University Member category requires a verified @hacettepe.edu.tr or @ogrenci.hacettepe.edu.tr email.');
      }
      const existing = sql.registration.get(auth.user.id);
      const isNew = !existing || existing.status === 'cancelled';
      if (isNew && !isRegistrationOpen(now())) {
        throw new HttpError(403, `Registration closed on ${importantDate('registration').dateLabel}.`);
      }
      // Once the organizers have acted on a registration, its category is settled.
      if (!isNew && existing.status !== 'registered' && existing.category !== data.category) {
        throw new HttpError(409, 'The category can no longer be changed here. Please contact the organizers.');
      }

      if (!existing) {
        withReference('GC27-R', (code) => sql.insertRegistration.run(
          auth.user.id, code, data.category, data.affiliation, data.dietary, data.notes, feeTierAt(now()),
        ));
      } else {
        sql.updateRegistration.run(
          data.category, data.affiliation, data.dietary, data.notes,
          isNew || !existing.fee_tier ? feeTierAt(now()) : existing.fee_tier,
          isNew ? 'registered' : existing.status,
          auth.user.id,
        );
      }
      const portal = portalState(auth);
      if (isNew) {
        notify(mailer.sendRegistrationReceived({ to: auth.user.email, fullName: auth.user.fullName, registration: portal.registration }), 'registration');
      }
      sendJson(res, 200, { portal });
    },

    'DELETE /api/registration': (req, res) => {
      const auth = getAuth().requireUser(req);
      const existing = sql.registration.get(auth.user.id);
      if (!existing || existing.status === 'cancelled') throw new HttpError(404, 'There is no active registration to cancel.');
      sql.cancelRegistration.run(auth.user.id);
      sendJson(res, 200, { portal: portalState(auth) });
    },

    /** A printable page the participant can keep or show to their institution. */
    'GET /api/registration/confirmation': (req, res) => {
      const auth = getAuth().requireUser(req);
      const row = sql.registration.get(auth.user.id);
      if (!row) throw new HttpError(404, 'You have not registered yet.');
      const reg = formatRegistration(row);
      const rows = [
        ['Reference', reg.referenceCode],
        ['Participant', auth.user.fullName],
        ['Affiliation', reg.affiliation],
        ['Email', auth.user.email],
        ['Category', reg.category],
        ['Fee', `${reg.feeLabel} (${reg.feeTierLabel} rate)`],
        ['Status', REGISTRATION_STATUSES[reg.status] ?? reg.status],
        ['Received', `${reg.createdAt} UTC`],
      ].map(([label, value]) => `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join('');
      const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(reg.referenceCode)} registration confirmation</title>
<style>body{font:16px/1.5 Georgia,serif;color:#0E2A1D;max-width:42rem;margin:3rem auto;padding:0 1.25rem}img{height:44px}h1{font-weight:400;font-size:1.8rem;border-top:3px solid #EC1C24;padding-top:1.25rem;margin:1.5rem 0 .25rem}table{border-collapse:collapse;width:100%;margin:1.5rem 0}th,td{text-align:left;padding:.6rem 0;border-bottom:1px solid #c9d2cd;vertical-align:top;overflow-wrap:anywhere}th{width:9rem;font-weight:600}p{margin:.25rem 0}@media print{body{margin:0 auto}}</style></head>
<body><img src="/assets/hacettepe-logo-en.svg" alt="${escapeHtml(CONFERENCE_META.host)}">
<h1>Registration confirmation</h1><p>${escapeHtml(CONFERENCE_META.edition)} on ${escapeHtml(CONFERENCE_META.title)} (${escapeHtml(CONFERENCE_META.code)})</p>
<p>${escapeHtml(CONFERENCE_META.datesLabel)}, ${escapeHtml(CONFERENCE_META.host)}, ${escapeHtml(CONFERENCE_META.campus)}</p>
<table><tbody>${rows}</tbody></table><p>This page confirms that the registration was received. It is not a payment receipt.</p></body></html>`;
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'",
      });
      res.end(html);
    },
  };

  return { routes, portalState };
}
