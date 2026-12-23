const FORM_PATH = /^\/(?:a\/[\w.-]+\/)?forms\/(?:u\/\d+\/)?d\/(?:e\/)?[\w-]+\/viewform\/?$/;

/**
 * Reads one entry of src/config/googleForms.js.
 * state: 'unset' (no link yet), 'invalid' (with a reason), or 'ready'.
 */
export function inspectForm(form) {
  const raw = String(form?.url ?? '').trim();
  if (!raw) return { state: 'unset' };
  const invalid = (reason) => ({ state: 'invalid', reason });
  if (!URL.canParse(raw)) return invalid(`"${raw}" is not a web address.`);
  const url = new URL(raw);
  if (url.protocol !== 'https:') return invalid('the link must start with https://');

  // Short links work, but Google's redirect drops pre-filled answers and embedding.
  if (url.hostname === 'forms.gle') return { state: 'ready', href: url.href, embed: false, prefill: false };
  if (url.hostname !== 'docs.google.com') return invalid(`"${url.hostname}" is not a Google Forms address.`);
  if (/\/edit\/?$/.test(url.pathname)) return invalid('this is the link for editing the form. Use the one from "Send", which ends in /viewform.');
  if (!FORM_PATH.test(url.pathname)) return invalid('the link should end in /viewform.');
  for (const [name, id] of Object.entries(form.entries ?? {})) {
    if (id && !/^(?:entry\.)?\d+$/.test(String(id))) return invalid(`entry "${name}" should look like entry.123456789, not "${id}".`);
  }
  return { state: 'ready', href: `${url.origin}${url.pathname}`, embed: form.embed !== false, prefill: true };
}

/** `answers` uses the names in `entries`, e.g. { track: '01 · Green Chemistry' }. */
export function formLink(form, answers = {}, { embedded = false } = {}) {
  const info = inspectForm(form);
  if (info.state !== 'ready') return '';
  const url = new URL(info.href);
  if (!info.prefill) return url.href;
  if (embedded) url.searchParams.set('embedded', 'true');
  for (const [name, value] of Object.entries(answers)) {
    const id = String(form.entries?.[name] ?? '').replace(/^entry\./, '');
    if (id && value) {
      url.searchParams.set('usp', 'pp_url');
      url.searchParams.set(`entry.${id}`, value);
    }
  }
  return url.href;
}
