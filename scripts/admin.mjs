/**
 * Manage organizer access from the server's command line.
 *
 *   npm run admin -- list
 *   npm run admin -- grant  person@example.org
 *   npm run admin -- revoke person@example.org
 *
 * The person first creates a normal account on the website. There is no default
 * organizer and no organizer password: they sign in like everybody else.
 */
import { existsSync } from 'node:fs';
import { loadEnvFile, readConfig } from '../server/config.mjs';
import { openDatabase } from '../server/db.mjs';

const [command, rawEmail] = process.argv.slice(2);
const email = String(rawEmail || '').trim().toLowerCase();

function stop(message) {
  console.error(message);
  process.exit(1);
}

if (!['list', 'grant', 'revoke'].includes(command) || (command !== 'list' && !email)) {
  stop('Usage: npm run admin -- list | grant <email> | revoke <email>');
}

loadEnvFile();
const { dbPath } = readConfig();
if (!existsSync(dbPath)) stop(`No database at ${dbPath}. Start the server once first.`);
const db = openDatabase(dbPath);

try {
  if (command === 'list') {
    const rows = db.prepare("SELECT email, full_name, email_verified FROM users WHERE role = 'admin' ORDER BY email").all();
    for (const row of rows) console.log(`${row.email}  ${row.full_name}${row.email_verified ? '' : '  (email not verified: no access yet)'}`);
    if (!rows.length) console.log('No organizers yet.');
  } else {
    const user = db.prepare('SELECT id, email_verified FROM users WHERE email = ?').get(email);
    if (!user) stop(`No account for ${email}. They need to create one on the website first.`);
    const role = command === 'grant' ? 'admin' : 'participant';
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, user.id);
    db.prepare("INSERT INTO admin_audit (admin_email, action, target) VALUES ('command line', ?, ?)").run(command, email);
    console.log(command === 'grant' ? `${email} is now an organizer.` : `${email} is no longer an organizer.`);
    if (command === 'grant' && !user.email_verified) console.log('Access starts once they verify their email address.');
    if (command === 'revoke' && readConfig().adminEmails.includes(email)) {
      console.log('This address is also in GC27_ADMIN_EMAILS. Remove it there, or access returns at the next restart.');
    }
  }
} finally {
  db.close();
}
