import { createHash, randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { UPLOAD_RULES } from '../src/data/rules.js';
import { HttpError, readBody } from './http.mjs';

const MIME = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/** Keep a readable name for the committee; never use it as a path. */
export function safeFilename(raw) {
  let name;
  try {
    name = decodeURIComponent(String(raw || ''));
  } catch {
    throw new HttpError(400, 'The file name could not be read.');
  }
  name = basename(name.normalize('NFC').replaceAll('\\', '/'))
    .replace(/[\p{C}<>:"/\\|?*]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
  const ext = extname(name).toLowerCase();
  if (!UPLOAD_RULES.extensions.includes(ext)) {
    throw new HttpError(415, 'Only PDF and Word (.docx) files are accepted.');
  }
  const stem = name.slice(0, -ext.length).replace(/^\.+|[. ]+$/g, '').slice(0, 100) || 'abstract';
  return { name: `${stem}${ext}`, ext };
}

/** File names inside a ZIP, read from its central directory. */
function zipEntries(buffer) {
  const end = buffer.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (end === -1 || end + 22 > buffer.length) return null;
  const count = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16);
  const names = [];
  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) return null;
    const nameLength = buffer.readUInt16LE(offset + 28);
    names.push(buffer.toString('utf8', offset + 46, offset + 46 + nameLength));
    offset += 46 + nameLength + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32);
  }
  return names;
}

export function assertContentMatches(buffer, ext) {
  if (buffer.length === 0) throw new HttpError(400, 'The file is empty.');
  if (ext === '.pdf') {
    if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw new HttpError(415, 'This file is not a PDF document.');
    return;
  }
  const isZip = buffer.length > 4 && buffer.readUInt32LE(0) === 0x04034b50;
  const names = isZip ? zipEntries(buffer) : null;
  if (!names?.includes('[Content_Types].xml') || !names.includes('word/document.xml')) {
    throw new HttpError(415, 'This file is not a Word .docx document.');
  }
  if (names.some((name) => /vbaProject\.bin$/i.test(name))) {
    throw new HttpError(415, 'Word files with macros are not accepted.');
  }
}

export async function receiveUpload(req, uploadsDir) {
  const { name, ext } = safeFilename(req.headers['x-file-name']);
  const buffer = await readBody(req, UPLOAD_RULES.maxBytes);
  assertContentMatches(buffer, ext);
  await mkdir(uploadsDir, { recursive: true });
  // The stored name is random and has no extension, so nothing can be opened or run by path.
  const storageName = randomUUID();
  const target = join(uploadsDir, storageName);
  await writeFile(`${target}.part`, buffer, { flag: 'wx' });
  await rename(`${target}.part`, target);
  return {
    storageName,
    originalName: name,
    mime: MIME[ext],
    size: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex'),
  };
}

export async function discardUpload(uploadsDir, storageName) {
  if (storageName) await rm(join(uploadsDir, basename(storageName)), { force: true }).catch(() => {});
}
