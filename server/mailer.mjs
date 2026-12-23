import { CONFERENCE_META, importantDate } from '../src/data/conference.js';
import { sendSmtp } from './smtp.mjs';

const SIGNATURE = `${CONFERENCE_META.code} · ${CONFERENCE_META.department} · ${CONFERENCE_META.host}`;

const CODE_MAILS = {
  verify: { subject: 'Email verification code', line: 'Your GC27 email verification code is', minutes: 15 },
  'login-2fa': { subject: 'Sign-in code', line: 'Your GC27 sign-in code is', minutes: 10 },
  reset: { subject: 'Password reset code', line: 'Your GC27 password reset code is', minutes: 15 },
};

/**
 * Three transports, chosen by what is configured:
 *   webhook      POST { from, to, subject, text } to GC27_MAIL_WEBHOOK
 *   smtp         GC27_SMTP_HOST and friends
 *   dev-preview  nothing is sent; the code is returned so the page can show it
 */
export function createMailer(config = {}) {
  const from = config.from || '';
  const mode = config.webhookUrl ? 'webhook' : (config.smtpHost ? 'smtp' : 'dev-preview');
  if (mode !== 'dev-preview' && !from) {
    throw new Error('GC27_MAIL_FROM is required once an e-mail provider is configured, e.g. "GC27 <gc27@your-domain>".');
  }
  if (Boolean(config.smtpUser) !== Boolean(config.smtpPass)) {
    throw new Error('Set both GC27_SMTP_USER and GC27_SMTP_PASS, or neither.');
  }

  async function send({ to, subject, text }) {
    const mail = { from, to, replyTo: config.replyTo || '', subject: `GC27 · ${subject}`, text: `${text}\n\n${SIGNATURE}` };
    if (mode === 'webhook') {
      const headers = { 'Content-Type': 'application/json' };
      if (config.webhookToken) headers.Authorization = `Bearer ${config.webhookToken}`;
      const res = await fetch(config.webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(mail),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`Mail relay failed with status ${res.status}`);
      return true;
    }
    if (mode === 'smtp') {
      await sendSmtp({
        host: config.smtpHost,
        port: config.smtpPort || (config.smtpSecure ? 465 : 587),
        secure: Boolean(config.smtpSecure),
        user: config.smtpUser || '',
        pass: config.smtpPass || '',
        allowPlaintext: Boolean(config.smtpAllowPlaintext),
        tlsOptions: config.tlsOptions,
      }, mail);
      return true;
    }
    return false;
  }

  return {
    mode,

    async sendCode({ to, fullName, code, purpose }) {
      const kind = CODE_MAILS[purpose];
      const delivered = await send({
        to,
        subject: kind.subject,
        text: `Hello ${fullName},\n\n${kind.line}: ${code}\nIt expires in ${kind.minutes} minutes. If you did not ask for it, ignore this message.`,
      });
      return delivered ? {} : { previewCode: code };
    },

    sendRegistrationReceived: ({ to, fullName, registration }) => send({
      to,
      subject: `Registration received (${registration.referenceCode})`,
      text: [
        `Hello ${fullName},`,
        '',
        'We have received your conference registration.',
        `Reference: ${registration.referenceCode}`,
        `Category: ${registration.category}`,
        `Fee: ${registration.feeLabel} (${registration.feeTierLabel} rate)`,
        '',
        `${CONFERENCE_META.title}, ${CONFERENCE_META.datesLabel}, ${CONFERENCE_META.campus}.`,
        'This is not a payment receipt.',
      ].join('\n'),
    }),

    sendAbstractReceived: ({ to, fullName, abstract }) => send({
      to,
      subject: `Abstract received (${abstract.referenceCode})`,
      text: [
        `Hello ${fullName},`,
        '',
        'We have received your abstract.',
        `Reference: ${abstract.referenceCode}`,
        `Title: ${abstract.title}`,
        `Track: ${abstract.track}`,
        '',
        `You can change it in your account until review starts, and no later than ${CONFERENCE_META.abstractDeadlineLabel}.`,
        `Notification of acceptance: ${importantDate('notification').dateLabel}.`,
      ].join('\n'),
    }),
  };
}
