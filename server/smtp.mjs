/**
 * Minimal SMTP submission client (RFC 5321) on Node's own net/tls modules, so the
 * server runs without any npm package. Supports implicit TLS (port 465), STARTTLS
 * (port 587) and AUTH PLAIN / LOGIN.
 */
import { randomUUID } from 'node:crypto';
import net from 'node:net';
import os from 'node:os';
import tls from 'node:tls';

const TIMEOUT_MS = 20_000;

function encodeHeader(value) {
  const clean = String(value).replace(/[\r\n]+/g, ' ');
  if (/^[\x20-\x7e]*$/.test(clean)) return clean;
  // RFC 2047: an encoded word is limited to 75 characters; split on code points.
  const words = [];
  let chunk = '';
  for (const char of clean) {
    if (Buffer.byteLength(chunk + char, 'utf8') > 42) {
      words.push(chunk);
      chunk = '';
    }
    chunk += char;
  }
  words.push(chunk);
  return words.map((word) => `=?UTF-8?B?${Buffer.from(word, 'utf8').toString('base64')}?=`).join('\r\n ');
}

/** 'GC27 Secretariat <gc27@example.org>' or a bare address. */
export function parseMailbox(value) {
  const text = String(value || '').trim();
  const match = text.match(/^(.*?)<([^<>\s]+)>$/);
  const address = match ? match[2] : text;
  const name = match ? match[1].trim().replace(/^"|"$/g, '') : '';
  if (!/^[^\s@<>]+@[^\s@<>]+$/.test(address)) throw new Error(`Not a valid mailbox: "${text}"`);
  return { name, address };
}

function formatMailbox({ name, address }) {
  if (!name) return address;
  const encoded = encodeHeader(name);
  return encoded === name ? `"${name.replace(/["\\]/g, '')}" <${address}>` : `${encoded} <${address}>`;
}

export function buildMessage({ from, to, replyTo, subject, text, date = new Date() }) {
  const sender = parseMailbox(from);
  const headers = [
    `From: ${formatMailbox(sender)}`,
    `To: ${parseMailbox(to).address}`,
    ...(replyTo ? [`Reply-To: ${formatMailbox(parseMailbox(replyTo))}`] : []),
    `Subject: ${encodeHeader(subject)}`,
    `Date: ${date.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${randomUUID()}@${sender.address.split('@')[1]}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    'Auto-Submitted: auto-generated',
  ];
  const body = Buffer.from(text.replace(/\r?\n/g, '\r\n'), 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n');
  return `${headers.join('\r\n')}\r\n\r\n${body}\r\n`;
}

/** Reads one SMTP reply at a time from a socket. */
function replyReader(socket) {
  let buffer = '';
  let lines = [];
  const ready = [];
  const waiting = [];
  let failure = null;

  function settle() {
    while (ready.length && waiting.length) waiting.shift().resolve(ready.shift());
    if (failure) while (waiting.length) waiting.shift().reject(failure);
  }
  function fail(err) {
    failure ??= err;
    settle();
  }
  const onData = (chunk) => {
    buffer += chunk.toString('utf8');
    if (buffer.length > 64 * 1024) return fail(new Error('SMTP reply too long'));
    let end;
    while ((end = buffer.indexOf('\r\n')) !== -1) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      lines.push(line);
      if (/^\d{3}(?: |$)/.test(line)) {
        ready.push({ code: Number(line.slice(0, 3)), lines });
        lines = [];
      }
    }
    return settle();
  };
  const onError = (err) => fail(err);
  const onClose = () => fail(new Error('SMTP connection closed unexpectedly'));
  const onTimeout = () => {
    fail(new Error('SMTP server did not answer in time'));
    socket.destroy();
  };
  socket.on('data', onData).on('error', onError).on('close', onClose).on('timeout', onTimeout);
  socket.setTimeout(TIMEOUT_MS);

  return {
    next: () => new Promise((resolve, reject) => {
      waiting.push({ resolve, reject });
      settle();
    }),
    detach() {
      socket.off('data', onData).off('error', onError).off('close', onClose).off('timeout', onTimeout);
    },
  };
}

function connected(socket, event) {
  return new Promise((resolve, reject) => {
    socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error('Could not reach the SMTP server in time')));
    socket.once(event, resolve).once('error', reject);
  });
}

export async function sendSmtp({
  host, port, secure, user, pass, allowPlaintext = false, tlsOptions = {},
}, mail) {
  const message = buildMessage(mail);
  let socket = secure
    ? tls.connect({ host, port, servername: net.isIP(host) ? undefined : host, ...tlsOptions })
    : net.connect({ host, port });
  await connected(socket, secure ? 'secureConnect' : 'connect');
  let reader = replyReader(socket);

  async function expect(codes, command, label = command) {
    if (command !== undefined) socket.write(`${command}\r\n`);
    const reply = await reader.next();
    if (!codes.includes(reply.code)) {
      throw new Error(`SMTP server refused ${label ?? 'the connection'}: ${reply.lines.at(-1)}`);
    }
    return reply;
  }

  try {
    await expect([220]);
    const hello = `EHLO ${os.hostname().replace(/[^A-Za-z0-9.-]/g, '-') || 'localhost'}`;
    let features = (await expect([250], hello)).lines.map((line) => line.slice(4).toUpperCase());
    let encrypted = secure;

    if (!secure && features.some((line) => line.startsWith('STARTTLS'))) {
      await expect([220], 'STARTTLS');
      reader.detach();
      socket = tls.connect({ socket, servername: net.isIP(host) ? undefined : host, ...tlsOptions });
      await connected(socket, 'secureConnect');
      reader = replyReader(socket);
      encrypted = true;
      features = (await expect([250], hello)).lines.map((line) => line.slice(4).toUpperCase());
    }
    if (!encrypted && !allowPlaintext) {
      throw new Error('SMTP server offers no encryption. Use port 465 with GC27_SMTP_SECURE=1, or GC27_SMTP_ALLOW_PLAINTEXT=1 for a relay on this machine.');
    }

    if (user) {
      const auth = features.find((line) => line.startsWith('AUTH')) || '';
      if (auth.includes('PLAIN')) {
        const token = Buffer.from(`\0${user}\0${pass}`, 'utf8').toString('base64');
        await expect([235], `AUTH PLAIN ${token}`, 'the user name or password');
      } else if (auth.includes('LOGIN')) {
        await expect([334], 'AUTH LOGIN');
        await expect([334], Buffer.from(user, 'utf8').toString('base64'), 'the user name');
        await expect([235], Buffer.from(pass, 'utf8').toString('base64'), 'the user name or password');
      } else {
        throw new Error('SMTP server supports neither AUTH PLAIN nor AUTH LOGIN');
      }
    }

    await expect([250], `MAIL FROM:<${parseMailbox(mail.from).address}>`);
    await expect([250, 251], `RCPT TO:<${parseMailbox(mail.to).address}>`);
    await expect([354], 'DATA');
    // Base64 body lines never start with a dot, so no dot-stuffing is needed.
    await expect([250], `${message}.`, 'the message');
    socket.write('QUIT\r\n');
  } finally {
    reader.detach();
    socket.on('error', () => {});
    socket.end();
    socket.setTimeout(2_000, () => socket.destroy());
  }
}
