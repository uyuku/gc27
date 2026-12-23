import { GOOGLE_FORMS } from '#google-forms-config';
import { importantDate } from '../data/conference.js';
import { isAbstractOpen, isRegistrationOpen } from '../data/rules.js';
import { openDialog, setupDialog } from '../lib/dialogs.js';
import { el } from '../lib/dom.js';
import { formLink, inspectForm } from '../lib/googleForms.js';

const FORMS = {
  registration: {
    title: 'Conference Registration',
    subject: 'The registration form',
    deadlineLabel: 'Final registration deadline',
    deadline: importantDate('registration').dateLabel,
    isOpen: isRegistrationOpen,
    closed: `Registration closed on ${importantDate('registration').dateLabel}.`,
  },
  abstract: {
    title: 'Abstract Submission',
    subject: 'The abstract submission form',
    deadlineLabel: 'Abstract submission deadline',
    deadline: importantDate('abstract').dateLabel,
    isOpen: isAbstractOpen,
    closed: `Abstract submission closed on ${importantDate('abstract').dateLabel}.`,
  },
};

/** What the visitor can do with a form today: { ready, embed } or { notice }. */
function availability(name) {
  const text = FORMS[name];
  if (!text.isOpen()) return { ready: false, badge: 'Closed', notice: text.closed };
  const form = inspectForm(GOOGLE_FORMS[name]);
  if (form.state !== 'ready') {
    return { ready: false, badge: 'Opens soon', notice: `${text.subject} is not open yet. It will be available here soon. ${text.deadlineLabel}: ${text.deadline}.` };
  }
  return { ready: true, badge: 'Open', embed: form.embed };
}

export function initFormsController() {
  const dialog = el('form-dialog');
  const frame = el('form-frame');
  setupDialog(dialog);

  function showForm(url) {
    const current = frame.querySelector('iframe');
    if (current?.src === url) return; // reopening keeps answers typed so far
    current?.remove();
    const iframe = document.createElement('iframe');
    iframe.title = el('form-dlg-title').textContent;
    iframe.referrerPolicy = 'no-referrer';
    iframe.addEventListener('load', () => { el('form-wait').hidden = true; });
    el('form-wait').hidden = false;
    iframe.src = url;
    frame.append(iframe);
  }

  function openForm(name, answers = {}) {
    const state = availability(name);
    const link = state.ready ? formLink(GOOGLE_FORMS[name], answers) : '';
    if (state.ready && !state.embed) {
      window.open(link, '_blank', 'noopener');
      return;
    }
    el('form-dlg-title').textContent = FORMS[name].title;
    el('form-dlg-kicker').textContent = `${FORMS[name].deadlineLabel}: ${FORMS[name].deadline}`;
    dialog.classList.toggle('dlg--notice', !state.ready);
    frame.hidden = !state.ready;
    el('form-notice').hidden = state.ready;
    el('form-open-tab').hidden = !state.ready;
    if (state.ready) {
      el('form-open-tab').href = link;
      showForm(formLink(GOOGLE_FORMS[name], answers, { embedded: true }));
    } else {
      el('form-notice-text').textContent = state.notice;
    }
    openDialog(dialog);
  }

  const category = () => document.querySelector('input[name="formCategory"]:checked')?.value;

  document.querySelectorAll('[data-open-form]').forEach((button) => {
    button.addEventListener('click', () => {
      openForm(button.dataset.openForm, 'useCategory' in button.dataset ? { category: category() } : {});
    });
  });
  document.querySelectorAll('[data-submit-track]').forEach((button) => {
    button.addEventListener('click', () => openForm('abstract', { track: button.dataset.submitTrack }));
  });

  const registration = availability('registration');
  el('regFormBadge').textContent = registration.badge;
  el('regFormBadge').classList.toggle('portal-badge--on', registration.ready);
  el('regFormOpen').hidden = !registration.ready;
  el('regFormNotice').hidden = registration.ready;
  if (registration.ready) {
    const updateLink = () => { el('regFormLink').href = formLink(GOOGLE_FORMS.registration, { category: category() }); };
    document.querySelectorAll('input[name="formCategory"]').forEach((input) => input.addEventListener('change', updateLink));
    updateLink();
  } else {
    el('regFormNotice').textContent = registration.notice;
  }
}
