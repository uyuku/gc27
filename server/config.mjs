import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = dirname(dirname(fileURLToPath(import.meta.url)));

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);

function flag(value) {
  return ['1', 'true', 'yes', 'on'].includes(String(value ?? '').trim().toLowerCase());
}

function wholeNumber(env, name, fallback, min, max) {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}, not "${raw}".`);
  }
  return value;
}

/** The database used to live in ./data. Keep using it there if one already exists. */
function defaultDataDir() {
  const legacy = join(ROOT_DIR, 'data');
  return existsSync(join(legacy, 'gc27.db')) ? legacy : join(ROOT_DIR, 'storage');
}

/** Read `.env` beside server.mjs. Variables already set in the environment win. */
export function loadEnvFile() {
  const file = join(ROOT_DIR, '.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

export function readConfig(env = process.env) {
  const publicUrl = (env.GC27_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (publicUrl && !URL.canParse(publicUrl)) {
    throw new Error(`GC27_PUBLIC_URL is not a valid address: "${publicUrl}".`);
  }
  const dataDir = env.GC27_DATA_DIR ? resolve(ROOT_DIR, env.GC27_DATA_DIR) : defaultDataDir();
  return {
    port: wholeNumber(env, 'PORT', 3000, 0, 65535),
    host: env.HOST || '127.0.0.1',
    production: env.NODE_ENV === 'production',
    publicUrl,
    trustProxy: wholeNumber(env, 'GC27_TRUST_PROXY', 0, 0, 5),
    dataDir,
    dbPath: join(dataDir, 'gc27.db'),
    uploadsDir: join(dataDir, 'uploads'),
    adminEmails: (env.GC27_ADMIN_EMAILS || '')
      .split(',').map((item) => item.trim().toLowerCase()).filter(Boolean),
    allowPreviewCodes: flag(env.GC27_ALLOW_PREVIEW_CODES),
    mailer: {
      webhookUrl: env.GC27_MAIL_WEBHOOK || '',
      webhookToken: env.GC27_MAIL_WEBHOOK_TOKEN || '',
      smtpHost: env.GC27_SMTP_HOST || '',
      smtpPort: wholeNumber(env, 'GC27_SMTP_PORT', 587, 1, 65535),
      smtpSecure: flag(env.GC27_SMTP_SECURE),
      smtpAllowPlaintext: flag(env.GC27_SMTP_ALLOW_PLAINTEXT),
      smtpUser: env.GC27_SMTP_USER || '',
      smtpPass: env.GC27_SMTP_PASS || '',
      from: env.GC27_MAIL_FROM || '',
      replyTo: env.GC27_MAIL_REPLY_TO || '',
    },
  };
}

/**
 * Without a mail provider the server shows verification codes on screen. That is
 * handy on a laptop and a hole on the internet: anyone could "verify" any address.
 * So it only starts that way on a loopback address outside production.
 */
export function assertSafeToStart(config, mailerMode) {
  if (mailerMode !== 'dev-preview' || config.allowPreviewCodes) return;
  const localUrl = !config.publicUrl || LOOPBACK.has(new URL(config.publicUrl).hostname);
  if (!config.production && LOOPBACK.has(config.host) && localUrl) return;
  throw new Error([
    'No e-mail provider is configured, so verification codes would be shown on screen to anyone.',
    'Set GC27_SMTP_HOST (or GC27_MAIL_WEBHOOK) and GC27_MAIL_FROM in .env; see .env.example.',
    'For a private trial only, set GC27_ALLOW_PREVIEW_CODES=1.',
  ].join('\n'));
}
