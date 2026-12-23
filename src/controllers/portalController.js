import { importantDate } from '../data/conference.js';
import { classifyEmailDomain, isAbstractOpen } from '../data/rules.js';
import { ApiClient } from '../lib/api.js';
import { openDialog, setupDialog } from '../lib/dialogs.js';
import { el } from '../lib/dom.js';
import { createAbstractForm } from './abstractForm.js';
import { renderAccount } from './accountView.js';

/** Which panel of the account window is visible, with its heading. */
const PANELS = {
  login: { panel: 'loginForm', kicker: 'Conference Portal', title: 'Sign In', focus: 'login-email' },
  register: { panel: 'registerForm', kicker: 'Conference Portal', title: 'Create Account', focus: 'reg-name' },
  code: { panel: 'login2faBox', kicker: 'Security check', title: 'Enter Sign-In Code', focus: 'login-2fa-code' },
  forgot: { panel: 'forgotForm', kicker: 'Conference Portal', title: 'Reset Password', focus: 'forgot-email' },
  reset: { panel: 'resetForm', kicker: 'Conference Portal', title: 'Choose a New Password', focus: 'reset-code' },
  portal: { panel: 'portalPanel', kicker: 'Conference Portal', title: 'My Account' },
};

export function initPortalController() {
  const api = new ApiClient();
  const dialog = el('auth-dialog');
  setupDialog(dialog);

  const state = { user: null, registration: null, abstracts: [], editingRegistration: false };
  let challenge = null; // the sign-in waiting for its 6-digit code
  let wanted = null; // { track } when somebody asked to submit before signing in

  function say(id, message = '', isError = false) {
    el(id).textContent = message;
    el(id).classList.toggle('form-status--err', isError);
  }

  function note(message = '') {
    el('authContextNote').textContent = message;
    el('authContextNote').hidden = !message;
  }

  /** In preview mode (no e-mail provider) the server returns the code and we show it. */
  function preview(id, code) {
    el(id).textContent = code ? `Preview mode, no email was sent. Your code is ${code}.` : '';
    el(id).hidden = !code;
  }

  const actions = {
    editRegistration() {
      state.editingRegistration = true;
      say('regFormStatus');
      render();
      document.querySelector('#registrationForm input[name="category"]:checked')?.focus();
    },
    async cancelRegistration() {
      if (!window.confirm('Cancel your conference registration?')) return;
      await attempt('regFormStatus', async () => {
        applyPortal((await api.cancelRegistration()).portal);
        say('regFormStatus', 'Your registration is cancelled.');
      });
    },
    editAbstract(item) {
      dialog.close();
      abstractForm.open({ item, user: state.user });
    },
    async removeAbstract(item) {
      const question = item.status === 'draft'
        ? `Delete the draft "${item.title}"? This cannot be undone.`
        : `Withdraw "${item.title}" (${item.referenceCode})? It cannot be submitted again under this reference.`;
      if (!window.confirm(question)) return;
      await attempt('abstractsStatus', async () => {
        applyPortal((await api.removeAbstract(item.id)).portal);
        say('abstractsStatus', item.status === 'draft' ? 'Draft deleted.' : `${item.referenceCode} is withdrawn.`);
      });
    },
  };

  const render = () => renderAccount(state, actions);

  function applyPortal(payload) {
    state.user = payload?.authenticated ? payload.user : null;
    state.registration = payload?.registration ?? null;
    state.abstracts = payload?.abstracts ?? [];
    state.editingRegistration = false;
    if (payload?.verification) preview('verifyDevPreview', payload.verification.devPreviewCode);
    render();
  }

  const abstractForm = createAbstractForm({
    api,
    onPortal: applyPortal,
    onSubmitted(message) {
      openAccount('portal', message);
      dialog.querySelector('.dlg__body').scrollTop = 0; // the message is at the top
    },
  });

  function show(name) {
    for (const { panel } of Object.values(PANELS)) el(panel).hidden = panel !== PANELS[name].panel;
    const tabbed = name === 'login' || name === 'register';
    el('authTabs').hidden = !tabbed;
    for (const [tab, own] of [['authTabLogin', 'login'], ['authTabRegister', 'register']]) {
      el(tab).setAttribute('aria-selected', String(own === name));
      el(tab).tabIndex = own === name ? 0 : -1;
    }
    el('auth-dlg-kicker').textContent = PANELS[name].kicker;
    el('auth-dlg-title').textContent = PANELS[name].title;
    dialog.classList.toggle('dlg--narrow', name !== 'portal');
    for (const id of ['loginStatus', 'login2faStatus', 'forgotStatus', 'resetStatus', 'registerStatus', 'verifyStatus', 'regFormStatus', 'abstractsStatus']) say(id);
    const focus = name === 'portal' && state.user && !state.user.emailVerified ? 'verify-code' : PANELS[name].focus;
    if (dialog.open && focus) el(focus).focus();
  }

  function openAccount(name, message = '') {
    note(message);
    openDialog(dialog);
    show(state.user ? 'portal' : (name === 'register' ? 'register' : 'login'));
  }

  /** Continue to the abstract form, stopping at whatever is still missing. */
  function openAbstract(track = '') {
    if (!isAbstractOpen()) return openAccount('login', `Abstract submission closed on ${importantDate('abstract').dateLabel}.`);
    wanted = null;
    if (!state.user) {
      wanted = { track };
      return openAccount('login', 'Sign in or create an account to submit your abstract.');
    }
    if (!state.user.emailVerified) {
      wanted = { track };
      return openAccount('portal', 'Confirm your email address to submit an abstract.');
    }
    if (dialog.open) dialog.close();
    return abstractForm.open({ track, user: state.user });
  }

  function continueSignedIn() {
    if (wanted) openAbstract(wanted.track);
    else show('portal');
  }

  async function attempt(statusId, work) {
    try {
      await work();
    } catch (err) {
      if (err.status === 401 && state.user) {
        // The session ended elsewhere (expired, or signed out in another tab).
        applyPortal(null);
        openAccount('login', 'Your session has ended. Please sign in again.');
        return;
      }
      say(statusId, err.message, true);
    }
  }

  function onSubmit(formId, statusId, busy, work) {
    el(formId).addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = event.submitter;
      if (button) button.disabled = true;
      say(statusId, busy);
      await attempt(statusId, work);
      if (button) button.disabled = false;
    });
  }

  onSubmit('loginForm', 'loginStatus', 'Signing in...', async () => {
    const reply = await api.login({ email: el('login-email').value, password: el('login-password').value });
    el('login-password').value = '';
    challenge = reply.challengeToken;
    el('login2faDesc').textContent = `Enter the 6-digit code sent to ${reply.email}.`;
    preview('login2faPreview', reply.devPreviewCode);
    show('code');
  });

  onSubmit('login2faForm', 'login2faStatus', 'Checking the code...', async () => {
    const payload = await api.verifyLogin({ challengeToken: challenge, code: el('login-2fa-code').value });
    challenge = null;
    el('login2faForm').reset();
    applyPortal(payload);
    continueSignedIn();
  });

  onSubmit('registerForm', 'registerStatus', 'Creating your account...', async () => {
    const payload = await api.register({
      fullName: el('reg-name').value,
      affiliation: el('reg-affiliation').value,
      email: el('reg-email').value,
      password: el('reg-password').value,
    });
    el('registerForm').reset();
    el('regHacettepeHint').textContent = '';
    applyPortal(payload);
    continueSignedIn();
    if (!payload.verification.sent) say('verifyStatus', 'Your account is ready, but the email could not be sent. Try "Send a new code".', true);
  });

  onSubmit('forgotForm', 'forgotStatus', 'Sending...', async () => {
    const reply = await api.forgotPassword({ email: el('forgot-email').value });
    show('reset');
    preview('resetPreview', reply.devPreviewCode);
    say('resetStatus', reply.message);
  });

  onSubmit('resetForm', 'resetStatus', 'Saving...', async () => {
    await api.resetPassword({
      email: el('forgot-email').value, code: el('reset-code').value, password: el('reset-password').value,
    });
    el('login-email').value = el('forgot-email').value;
    el('resetForm').reset();
    preview('resetPreview');
    note();
    show('login');
    say('loginStatus', 'Your password has been changed. Please sign in.');
    el('login-password').focus();
  });

  onSubmit('verifyForm', 'verifyStatus', 'Checking the code...', async () => {
    const { portal } = await api.confirmEmail(el('verify-code').value);
    el('verifyForm').reset();
    preview('verifyDevPreview');
    note();
    applyPortal(portal);
    if (wanted) {
      openAbstract(wanted.track);
      return;
    }
    show('portal');
    say('regFormStatus', 'Your email address is confirmed. You can now register and submit abstracts.');
  });

  el('verifySendBtn').addEventListener('click', () => attempt('verifyStatus', async () => {
    say('verifyStatus', 'Sending...');
    const reply = await api.sendVerificationCode();
    preview('verifyDevPreview', reply.devPreviewCode);
    say('verifyStatus', reply.devPreviewCode ? 'A new code is shown above.' : `A new code was sent to ${state.user.email}.`);
  }));

  onSubmit('registrationForm', 'regFormStatus', 'Saving...', async () => {
    const before = state.registration;
    const { portal } = await api.saveRegistration({
      category: document.querySelector('#registrationForm input[name="category"]:checked')?.value,
      affiliation: el('rf-affiliation').value,
      dietary: el('rf-dietary').value,
      notes: el('rf-notes').value,
    });
    applyPortal(portal);
    say('regFormStatus', before && before.status !== 'cancelled'
      ? 'Changes saved.'
      : `You are registered. Your reference is ${portal.registration.referenceCode}.`);
    el('editRegBtn')?.focus();
  });
  el('cancelRegEditBtn').addEventListener('click', () => {
    state.editingRegistration = false;
    render();
    say('regFormStatus');
    el('editRegBtn')?.focus();
  });

  async function signOut() {
    await api.logout().catch(() => {});
    applyPortal(null);
    abstractForm.clear();
    for (const id of ['registrationForm', 'verifyForm', 'loginForm']) el(id).reset();
    preview('verifyDevPreview');
    wanted = null;
    note();
    if (dialog.open) show('login');
  }
  el('portalSignOutBtn').addEventListener('click', signOut);
  el('cardSignOutBtn').addEventListener('click', async () => {
    await signOut();
    document.querySelector('#portalLoggedOutView button').focus();
  });

  // Tabs: click, or arrow keys as in the ARIA tabs pattern.
  const tabs = { authTabLogin: 'login', authTabRegister: 'register' };
  for (const [id, name] of Object.entries(tabs)) el(id).addEventListener('click', () => show(name));
  el('authTabs').addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.target.id === 'authTabLogin' ? 'authTabRegister' : 'authTabLogin';
    show(tabs[next]);
    el(next).focus();
  });

  el('forgotBtn').addEventListener('click', () => {
    el('forgot-email').value = el('login-email').value;
    note();
    show('forgot');
  });
  el('login2faBackBtn').addEventListener('click', () => {
    challenge = null;
    el('login2faForm').reset();
    show('login');
  });
  document.querySelectorAll('[data-back-to-login]').forEach((button) => button.addEventListener('click', () => show('login')));

  document.querySelectorAll('[data-open-auth]').forEach((button) => button.addEventListener('click', () => {
    wanted = null;
    openAccount(button.dataset.openAuth);
  }));
  document.querySelectorAll('[data-open-abstract]').forEach((button) => button.addEventListener('click', () => openAbstract()));
  document.querySelectorAll('[data-submit-track]').forEach((button) => button.addEventListener('click', () => openAbstract(button.dataset.submitTrack)));

  document.querySelectorAll('[data-toggle-pw]').forEach((button) => button.addEventListener('click', () => {
    const input = el(button.dataset.togglePw);
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(reveal));
    button.textContent = reveal ? 'Hide' : 'Show';
  }));

  // Recognise Hacettepe addresses and offer the affiliation, without overwriting typed text.
  el('reg-email').addEventListener('input', () => {
    const { isHacettepe } = classifyEmailDomain(el('reg-email').value);
    const affiliation = el('reg-affiliation');
    el('regHacettepeHint').textContent = isHacettepe ? 'Hacettepe University address: you can register as a university member.' : '';
    if (isHacettepe && !affiliation.value) {
      affiliation.value = 'Hacettepe University';
      affiliation.dataset.suggested = 'true';
    } else if (!isHacettepe && affiliation.dataset.suggested) {
      affiliation.value = '';
      delete affiliation.dataset.suggested;
    }
  });
  el('reg-affiliation').addEventListener('input', () => { delete el('reg-affiliation').dataset.suggested; });

  abstractForm.clear();
  render();
  api.session().then((session) => {
    applyPortal(session);
    if (window.location.hash === '#account') openAccount('login'); // link from the organizer panel
  }).catch(() => {}); // signed-out view stays; the first action reports the problem
}
