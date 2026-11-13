const HACETTEPE_DOMAINS = new Set([
  'hacettepe.edu.tr',
  'ogrenci.hacettepe.edu.tr',
]);

export function classifyEmailDomain(email) {
  const normalized = String(email || '').trim().toLowerCase();
  const atIndex = normalized.lastIndexOf('@');
  if (atIndex <= 0) {
    return { isHacettepe: false, domain: '', role: 'external' };
  }
  const domain = normalized.slice(atIndex + 1);
  if (domain === 'hacettepe.edu.tr') {
    return { isHacettepe: true, domain, role: 'staff' };
  }
  if (domain === 'ogrenci.hacettepe.edu.tr') {
    return { isHacettepe: true, domain, role: 'student' };
  }
  return {
    isHacettepe: HACETTEPE_DOMAINS.has(domain),
    domain,
    role: 'external',
  };
}

export function createMailer(config = {}) {
  const webhookUrl = config.webhookUrl || process.env.GC27_MAIL_WEBHOOK || '';
  const smtpHost = config.smtpHost || process.env.GC27_SMTP_HOST || '';
  const fromAddress = config.from || process.env.GC27_MAIL_FROM || 'gc27@hacettepe.edu.tr';

  const mode = webhookUrl ? 'webhook' : (smtpHost ? 'smtp' : 'dev-preview');

  async function sendVerificationCode({ to, fullName, code, purpose = 'verify' }) {
    const is2fa = purpose === 'login-2fa';
    const subject = is2fa
      ? 'GC27 · Two-Factor Sign-In Code'
      : 'GC27 · Email Verification Code';
    const text = [
      `Hello ${fullName || 'Participant'},`,
      '',
      is2fa
        ? `Your GC27 two-factor sign-in code is: ${code}`
        : `Your GC27 email verification code is: ${code}`,
      is2fa ? 'This code expires in 10 minutes.' : 'This code expires in 15 minutes.',
      '',
      'Department of Chemistry · Hacettepe University',
    ].join('\n');

    if (mode === 'webhook') {
      const headers = { 'Content-Type': 'application/json' };
      const token = config.webhookToken || process.env.GC27_MAIL_WEBHOOK_TOKEN || '';
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ from: fromAddress, to, subject, text }),
      });
      if (!res.ok) {
        throw new Error(`Mail relay failed with status ${res.status}`);
      }
      return { delivered: true, mode };
    }

    if (mode === 'smtp') {
      throw new Error('SMTP transport configured (GC27_SMTP_HOST) but SMTP relay adapter is not installed yet.');
    }

    return {
      delivered: false,
      mode: 'dev-preview',
      previewCode: code,
    };
  }

  return { mode, fromAddress, sendVerificationCode };
}
