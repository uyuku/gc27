import { HACETTEPE_MEMBER_CATEGORY } from '../data/conference.js';
import {
  ABSTRACT_STATUSES, AUTHOR_EDITABLE_STATUSES, REGISTRATION_STATUSES, isAbstractOpen, isRegistrationOpen,
} from '../data/rules.js';
import { el, h } from '../lib/dom.js';

const row = (label, value) => h('div', {}, h('dt', {}, label), h('dd', {}, value));

/** Draws everything that depends on the signed-in account. `actions` are the buttons' handlers. */
export function renderAccount({ user, registration, abstracts, editingRegistration }, actions) {
  const signedIn = Boolean(user);
  el('navAccountBtn').textContent = signedIn ? 'My Account' : 'Sign In';
  el('navAccountBtn').dataset.openAuth = signedIn ? 'portal' : 'login';
  el('heroAuthBtn').textContent = signedIn ? 'My Account' : 'Sign In / Register';
  el('heroAuthBtn').dataset.openAuth = signedIn ? 'portal' : 'register';
  el('portalBadge').textContent = signedIn ? (user.emailVerified ? 'Signed in' : 'Verify email') : 'Not signed in';
  el('portalBadge').classList.toggle('portal-badge--on', signedIn);
  el('portalLoggedOutView').hidden = signedIn;
  el('portalLoggedInView').hidden = !signedIn;
  if (!signedIn) {
    for (const id of ['portalSummary', 'portalAbstractsList', 'registrationView', 'portalDlgName', 'portalDlgMeta']) el(id).textContent = '';
    return;
  }

  const active = abstracts.filter((item) => item.status !== 'withdrawn');
  el('portalSummary').replaceChildren(
    row('Participant', user.fullName),
    row('Email', user.emailVerified ? 'Verified' : 'Waiting for verification'),
    row('Registration', registration ? REGISTRATION_STATUSES[registration.status] : 'Not registered yet'),
    row('Abstracts', String(active.length)),
  );

  el('portalDlgName').textContent = user.fullName;
  el('portalDlgMeta').textContent = `${user.affiliation} · ${user.email}`;
  el('organizerLink').hidden = !user.isAdmin;
  el('emailVerifyCard').hidden = user.emailVerified;
  el('verifyCardDesc').textContent = `Enter the 6-digit code sent to ${user.email}. You can register and submit abstracts once it is confirmed.`;
  el('registrationPanel').hidden = !user.emailVerified;
  document.querySelectorAll('#portalPanel [data-open-abstract]').forEach((button) => { button.hidden = !isAbstractOpen(); });

  renderRegistration({ user, registration, editingRegistration }, actions);
  renderAbstracts(abstracts, actions);
}

function renderRegistration({ user, registration, editingRegistration }, actions) {
  const active = registration && registration.status !== 'cancelled';
  const showForm = !active ? isRegistrationOpen() : editingRegistration;
  const tag = el('registrationStatusTag');
  tag.hidden = !registration;
  if (registration) {
    tag.textContent = REGISTRATION_STATUSES[registration.status];
    tag.dataset.status = registration.status;
  }

  const view = el('registrationView');
  view.hidden = showForm && !registration;
  view.replaceChildren();
  if (active && !editingRegistration) {
    view.append(
      h('dl', { className: 'portal-summary' },
        row('Reference', registration.referenceCode),
        row('Category', registration.category),
        row('Fee', `${registration.feeLabel} (${registration.feeTierLabel} rate)`),
        row('Affiliation', registration.affiliation),
        row('Dietary requirement', registration.dietary || 'Not given'),
        registration.notes && row('Your notes', registration.notes),
        registration.adminNote && row('Note from the organizers', registration.adminNote)),
      h('div', { className: 'portal-item__actions' },
        h('a', { className: 'btn btn--ink btn--sm', href: '/api/registration/confirmation', target: '_blank', rel: 'noopener' }, 'Confirmation Page'),
        h('button', { type: 'button', className: 'btn btn--ink btn--sm', id: 'editRegBtn', onclick: actions.editRegistration }, 'Edit'),
        h('button', { type: 'button', className: 'btn btn--danger btn--sm', onclick: actions.cancelRegistration }, 'Cancel Registration')),
    );
  } else if (!showForm) {
    view.append(h('p', { className: 'portal-item__empty' }, 'Registration is closed.'));
  } else if (registration && !active) {
    view.append(h('p', { className: 'portal-item__empty' }, `Your registration ${registration.referenceCode} is cancelled. You can register again below.`));
  }

  el('registrationForm').hidden = !showForm;
  if (!showForm) return;
  const member = el('hacettepeMemberOpt');
  member.hidden = !user.isHacettepe;
  member.querySelector('input').disabled = !user.isHacettepe;
  const settled = active && registration.status !== 'registered';
  for (const input of document.querySelectorAll('#registrationForm input[name="category"]')) {
    input.checked = registration ? input.value === registration.category : user.isHacettepe && input.value === HACETTEPE_MEMBER_CATEGORY;
    if (input.value !== HACETTEPE_MEMBER_CATEGORY) input.disabled = false;
    if (settled && !input.checked) input.disabled = true;
  }
  el('rf-affiliation').value = registration?.affiliation || user.affiliation;
  el('rf-dietary').value = registration?.dietary || el('rf-dietary').options[0].value;
  el('rf-notes').value = registration?.notes || '';
  el('saveRegBtn').textContent = active ? 'Save Changes' : 'Register';
  el('cancelRegEditBtn').hidden = !active;
}

function renderAbstracts(abstracts, actions) {
  const list = el('portalAbstractsList');
  if (!abstracts.length) {
    list.replaceChildren(h('p', { className: 'portal-item__empty' }, isAbstractOpen() ? 'No abstracts yet.' : 'Abstract submission is closed.'));
    return;
  }
  list.replaceChildren(...abstracts.map((item) => {
    const editable = AUTHOR_EDITABLE_STATUSES.includes(item.status) && isAbstractOpen();
    const removable = item.status === 'draft' || !['withdrawn', 'rejected'].includes(item.status);
    return h('article', { className: 'portal-item' },
      h('div', { className: 'portal-item__top' },
        h('span', { className: 'portal-item__ref' }, item.referenceCode),
        h('span', { className: 'status-tag', 'data-status': item.status }, ABSTRACT_STATUSES[item.status] ?? item.status)),
      h('h4', {}, item.title),
      h('p', {}, `${item.track} · ${item.presentationFormat}`),
      item.authors && h('p', {}, item.authors),
      item.file && h('p', {}, h('a', { href: `/api/abstracts/${item.id}/file` }, item.file.name)),
      item.reviewNote && h('p', { className: 'portal-item__note' }, `Note from the organizers: ${item.reviewNote}`),
      (editable || removable) && h('div', { className: 'portal-item__actions' },
        editable && h('button', {
          type: 'button', className: 'btn btn--ink btn--sm', 'aria-label': `Edit ${item.title}`, onclick: () => actions.editAbstract(item),
        }, 'Edit'),
        removable && h('button', {
          type: 'button', className: 'btn btn--danger btn--sm', 'aria-label': `${item.status === 'draft' ? 'Delete draft' : 'Withdraw'} ${item.title}`, onclick: () => actions.removeAbstract(item),
        }, item.status === 'draft' ? 'Delete Draft' : 'Withdraw')));
  }));
}
