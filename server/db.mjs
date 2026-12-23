import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Lowercase and strip accents, so "caglar" finds "ÇAĞLAR". SQLite's own LIKE only
 * folds A-Z. The Turkish dotless i has no decomposition and is mapped by hand.
 */
export function foldText(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ı', 'i');
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    affiliation TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    is_hacettepe INTEGER NOT NULL DEFAULT 0,
    hacettepe_role TEXT NOT NULL DEFAULT '',
    email_verified INTEGER NOT NULL DEFAULT 0,
    two_factor_enabled INTEGER NOT NULL DEFAULT 0,
    role TEXT NOT NULL DEFAULT 'participant',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS email_verifications (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS login_challenges (
    challenge_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf_token TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS abstracts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reference_code TEXT NOT NULL UNIQUE,
    track TEXT NOT NULL,
    presentation_format TEXT NOT NULL,
    title TEXT NOT NULL,
    authors TEXT NOT NULL,
    affiliation TEXT NOT NULL,
    keywords TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'submitted',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS registrations (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'registered',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS abstract_files (
    abstract_id INTEGER PRIMARY KEY REFERENCES abstracts(id) ON DELETE CASCADE,
    storage_name TEXT NOT NULL UNIQUE,
    original_name TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS admin_audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_email TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`;

/** Columns added after the first release. Existing databases are upgraded in place. */
const ADDED_COLUMNS = {
  users: {
    is_hacettepe: 'INTEGER NOT NULL DEFAULT 0',
    hacettepe_role: "TEXT NOT NULL DEFAULT ''",
    email_verified: 'INTEGER NOT NULL DEFAULT 0',
    two_factor_enabled: 'INTEGER NOT NULL DEFAULT 0',
    role: "TEXT NOT NULL DEFAULT 'participant'",
  },
  abstracts: {
    review_note: "TEXT NOT NULL DEFAULT ''",
    updated_at: 'TEXT',
    submitted_at: 'TEXT',
  },
  registrations: {
    reference_code: 'TEXT',
    affiliation: "TEXT NOT NULL DEFAULT ''",
    dietary: "TEXT NOT NULL DEFAULT ''",
    fee_tier: "TEXT NOT NULL DEFAULT ''",
    admin_note: "TEXT NOT NULL DEFAULT ''",
    created_at: 'TEXT',
  },
};

export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;');
  db.function('fold_text', { deterministic: true }, foldText);

  transaction(db, () => {
    db.exec(SCHEMA);
    for (const [table, columns] of Object.entries(ADDED_COLUMNS)) {
      const existing = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name));
      for (const [name, definition] of Object.entries(columns)) {
        if (!existing.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
      }
    }
    // Rows from before reference codes existed get a stable one.
    db.exec(`
      UPDATE registrations SET reference_code = 'GC27-R-' || upper(hex(randomblob(3))) WHERE reference_code IS NULL;
      UPDATE registrations SET created_at = updated_at WHERE created_at IS NULL;
      UPDATE registrations SET affiliation = (SELECT affiliation FROM users WHERE id = user_id) WHERE affiliation = '';
      UPDATE abstracts SET updated_at = created_at WHERE updated_at IS NULL;
      UPDATE abstracts SET submitted_at = created_at WHERE submitted_at IS NULL AND status <> 'draft';
      CREATE UNIQUE INDEX IF NOT EXISTS registrations_reference ON registrations(reference_code);
      CREATE INDEX IF NOT EXISTS abstracts_user ON abstracts(user_id);
      CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
    `);
  });
  return db;
}

/** Runs synchronous work in one write transaction. Never await inside it. */
export function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function isUniqueViolation(err, column = '') {
  return /UNIQUE constraint failed/.test(err?.message || '') && err.message.includes(column);
}
