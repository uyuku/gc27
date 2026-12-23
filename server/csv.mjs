/**
 * RFC 4180 CSV for Excel, LibreOffice and Google Sheets.
 *
 * Text typed by participants can start with = + - @ and would then run as a
 * formula on the organizer's computer. Such cells get a leading apostrophe,
 * which spreadsheets show as plain text (OWASP "CSV Injection"). Full-width
 * forms and leading blanks are covered too.
 */
const FORMULA_START = /^[\s\u00a0]*[=+\-@\uff1d\uff0b\uff0d\uff20|%]/u;

export function csvCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  let text = String(value);
  if (FORMULA_START.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return /[",\r\n;]|^\s|\s$/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** `columns` is [[header, row => value], ...]. The BOM makes Excel read UTF-8 (Turkish letters). */
export function toCsv(columns, rows) {
  const lines = [columns.map(([header]) => csvCell(header)).join(',')];
  for (const row of rows) lines.push(columns.map(([, read]) => csvCell(read(row))).join(','));
  return `\ufeff${lines.join('\r\n')}\r\n`;
}
