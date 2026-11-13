import { ApiClient } from '../lib/api.js';
import { countWords, el } from '../lib/dom.js';

function isHacettepeEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  const at = normalized.lastIndexOf('@');
  if (at <= 0) return false;
  const domain = normalized.slice(at + 1);
  return domain === 'hacettepe.edu.tr' || domain === 'ogrenci.hacettepe.edu.tr';
}

function installDialogDismissFallback(dialogs) {
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dlg) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dlg of dialogs) {
      let downOutside = false;
      dlg.addEventListener('pointerdown', (e) => { downOutside = outside(e, dlg); });
      dlg.addEventListener('pointerup', (e) => { if (downOutside && outside(e, dlg)) dlg.close(); });
    }
  }
  for (const dlg of dialogs) {
    dlg.addEventListener('close', () => { dlg.returnValue = ''; });
  }
}

export function initPortalController() {
  const api = new ApiClient();
  const authDlg = el('auth-dialog');
  const absDlg = el('abstract-dialog');
  const offlineNotice = el('authOfflineNotice');
  if (!authDlg || !absDlg) return;

  if (window.location.protocol === 'file:' && offlineNotice) {
    offlineNotice.hidden = false;
  }

  installDialogDismissFallback([authDlg, absDlg]);

  const state = {
    authenticated: false,
    user: null,
    registration: null,
    abstracts: [],
    afterAuthTrack: null,
    devPreviewCode: '',
    pending2FA: null,
  };

  function setStatus(id, msg = '', isErr = false) {
    const target = el(id);
    if (!target) return;
    target.textContent = msg;
    target.classList.toggle('form-status--err', Boolean(isErr));
  }

  function applyPortalPayload(payload) {
    state.authenticated = Boolean(payload?.authenticated);
    api.csrfToken = payload?.csrfToken || '';
    state.user = payload?.user || null;
    state.registration = payload?.registration || null;
    state.abstracts = Array.isArray(payload?.abstracts) ? payload.abstracts : [];
    state.pending2FA = null;
    if (payload?.verification?.devPreviewCode) {
      state.devPreviewCode = payload.verification.devPreviewCode;
    } else if (!state.authenticated || state.user?.emailVerified) {
      state.devPreviewCode = '';
    }
    renderState();
  }

  function renderAbstractList() {
    const container = el('portalAbstractsList');
    container.textContent = '';

    if (!state.abstracts.length) {
      const empty = document.createElement('p');
      empty.className = 'portal-item__empty';
      empty.textContent = 'No abstracts submitted yet.';
      container.appendChild(empty);
      return;
    }

    for (const item of state.abstracts) {
      const card = document.createElement('div');
      card.className = 'portal-item';

      const top = document.createElement('div');
      top.className = 'portal-item__top';
      const ref = document.createElement('span');
      ref.className = 'portal-item__ref';
      ref.textContent = `${item.referenceCode} · ${item.presentationFormat}`;
      const track = document.createElement('span');
      track.className = 'portal-item__track';
      track.textContent = item.track;
      top.append(ref, track);

      const heading = document.createElement('h4');
      heading.textContent = item.title;
      const meta = document.createElement('p');
      meta.textContent = `${item.authors} — ${item.affiliation}`;

      const acts = document.createElement('div');
      acts.className = 'portal-item__actions';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn--ink btn--sm';
      delBtn.textContent = 'Withdraw';
      delBtn.addEventListener('click', () => withdrawAbstract(item.id, delBtn));
      acts.appendChild(delBtn);

      card.append(top, heading, meta, acts);
      container.appendChild(card);
    }
  }

  function renderVerificationAndSecurity() {
    const user = state.user;
    const isHacettepe = Boolean(user?.isHacettepe);
    const verified = Boolean(user?.emailVerified);
    const twoFactorEnabled = Boolean(user?.twoFactorEnabled);

    el('portalEmailState').textContent = verified ? 'Verified' : 'Pending verification';
    el('portal2faState').textContent = twoFactorEnabled ? 'Enabled (email OTP)' : 'Off';

    const emailBadge = el('portalEmailBadge');
    emailBadge.textContent = verified ? 'Email Verified' : 'Email Unverified';
    emailBadge.classList.toggle('portal-badge--on', verified);

    const summaryRow = el('portalHacettepeRow');
    const summaryVal = el('portalHacettepeState');
    summaryRow.hidden = !isHacettepe;
    if (isHacettepe) {
      summaryVal.textContent = verified ? 'Verified Member' : 'Pending verification';
    }

    const dlgBadge = el('portalHacettepeBadge');
    dlgBadge.hidden = !isHacettepe;
    if (isHacettepe) {
      dlgBadge.textContent = verified ? 'Hacettepe Verified' : 'Hacettepe · Unverified';
      dlgBadge.classList.toggle('portal-badge--on', verified);
    }

    const verifyCard = el('emailVerifyCard');
    verifyCard.hidden = verified;
    if (!verified && user) {
      el('verifyCardTitle').textContent = isHacettepe
        ? 'Verify Hacettepe University Email'
        : 'Verify Your Email Address';
      el('verifyCardDesc').textContent = isHacettepe
        ? 'Enter the 6-digit verification code sent to your Hacettepe email to unlock abstract submissions and verified Hacettepe Member status.'
        : 'Enter the 6-digit verification code sent to your email address to enable abstract submissions and optional sign-in 2FA.';
    }

    const previewEl = el('verifyDevPreview');
    const sendBtn = el('verifySendBtn');
    if (state.devPreviewCode && !verified && user) {
      previewEl.textContent = `Local preview mode — verification code for ${user.email}: ${state.devPreviewCode}`;
      previewEl.hidden = false;
      sendBtn.textContent = 'Resend Code';
    } else {
      previewEl.hidden = true;
      sendBtn.textContent = 'Send Code';
    }

    const secBox = el('portalSecurityBox');
    const toggle2fa = el('toggle2faCheckbox');
    secBox.hidden = !verified;
    if (toggle2fa) {
      toggle2fa.checked = twoFactorEnabled;
      toggle2fa.disabled = !verified;
    }

    const hacettepeOpt = el('hacettepeMemberOpt');
    const hacettepeRadio = hacettepeOpt?.querySelector('input[type="radio"]');
    hacettepeOpt.hidden = !(isHacettepe && verified);
    if (hacettepeRadio) {
      hacettepeRadio.disabled = !(isHacettepe && verified);
      if (hacettepeOpt.hidden && hacettepeRadio.checked) hacettepeRadio.checked = false;
    }
  }

  function renderState() {
    const navAccount = el('navAccountBtn');
    const heroAuth = el('heroAuthBtn');
    const badge = el('portalBadge');
    const outView = el('portalLoggedOutView');
    const inView = el('portalLoggedInView');

    if (state.authenticated && state.user) {
      const first = state.user.fullName.split(/\s+/)[0] || state.user.fullName;
      navAccount.textContent = `Account · ${first}`;
      navAccount.dataset.openAuth = 'portal';
      heroAuth.textContent = 'My Account';
      heroAuth.dataset.openAuth = 'portal';

      badge.textContent = state.user.emailVerified ? 'Verified' : 'Unverified email';
      badge.classList.toggle('portal-badge--on', state.user.emailVerified);
      outView.hidden = true;
      inView.hidden = false;

      el('portalUserName').textContent = state.user.fullName;
      el('portalUserAffil').textContent = state.user.affiliation;
      el('portalRegState').textContent = state.registration ? state.registration.category : 'Not selected';
      el('portalAbsCount').textContent = String(state.abstracts.length);

      el('portalDlgName').textContent = state.user.fullName;
      el('portalDlgMeta').textContent = `${state.user.affiliation} · ${state.user.email}`;

      renderVerificationAndSecurity();

      if (state.registration) {
        const radio = document.querySelector(
          `#registrationForm input[name="category"][value="${CSS.escape(state.registration.category)}"]`,
        );
        if (radio) radio.checked = true;
        el('reg-notes').value = state.registration.notes || '';
      } else {
        document.querySelectorAll('#registrationForm input[name="category"]').forEach((r) => {
          r.checked = false;
        });
        el('reg-notes').value = '';
      }

      const authorsIn = el('abs-authors');
      const affilIn = el('abs-affil');
      if (!authorsIn.value) authorsIn.value = state.user.fullName;
      if (!affilIn.value) affilIn.value = state.user.affiliation;

      renderAbstractList();
    } else {
      navAccount.textContent = 'Sign In';
      navAccount.dataset.openAuth = 'login';
      heroAuth.textContent = 'Sign In / Register';
      heroAuth.dataset.openAuth = 'register';

      badge.textContent = 'Not signed in';
      badge.classList.remove('portal-badge--on');
      outView.hidden = false;
      inView.hidden = true;

      document.querySelectorAll('#registrationForm input[name="category"]').forEach((r) => {
        r.checked = false;
      });
      el('reg-notes').value = '';
      el('abs-authors').value = '';
      el('abs-affil').value = '';
    }
  }

  function setAuthMode(mode) {
    const tabs = el('authTabs');
    const loginTab = el('authTabLogin');
    const regTab = el('authTabRegister');
    const loginForm = el('loginForm');
    const login2faBox = el('login2faBox');
    const regForm = el('registerForm');
    const portal = el('portalPanel');
    const title = el('auth-dlg-title');
    const kicker = el('auth-dlg-kicker');

    setStatus('loginStatus');
    setStatus('login2faStatus');
    setStatus('registerStatus');
    setStatus('regFormStatus');
    setStatus('verifyStatus');
    setStatus('twoFactorStatus');

    if (state.authenticated) {
      tabs.hidden = true;
      loginForm.hidden = true;
      login2faBox.hidden = true;
      regForm.hidden = true;
      portal.hidden = false;
      kicker.textContent = 'My Account';
      title.textContent = 'Registration & Submissions';
      return;
    }

    if (mode === 'login-2fa' && state.pending2FA) {
      tabs.hidden = true;
      loginForm.hidden = true;
      regForm.hidden = true;
      portal.hidden = true;
      login2faBox.hidden = false;
      kicker.textContent = 'Security Check';
      title.textContent = 'Enter Sign-In Code';
      el('login2faDesc').textContent = `Enter the 6-digit sign-in code sent to ${state.pending2FA.email}.`;
      const previewEl = el('login2faPreview');
      if (state.pending2FA.devPreviewCode) {
        previewEl.textContent = `Local preview mode — 2FA code for ${state.pending2FA.email}: ${state.pending2FA.devPreviewCode}`;
        previewEl.hidden = false;
      } else {
        previewEl.hidden = true;
      }
      setTimeout(() => {
        el('login-2fa-code')?.focus();
      }, 20);
      return;
    }

    state.pending2FA = null;
    login2faBox.hidden = true;
    tabs.hidden = false;
    portal.hidden = true;
    const isReg = mode === 'register';
    loginTab.setAttribute('aria-selected', String(!isReg));
    regTab.setAttribute('aria-selected', String(isReg));
    loginForm.hidden = isReg;
    regForm.hidden = !isReg;
    kicker.textContent = 'Conference Portal';
    title.textContent = isReg ? 'Create Account' : 'Sign In';

    setTimeout(() => {
      el(isReg ? 'reg-name' : 'login-email')?.focus();
    }, 20);
  }

  function openAuth(mode, contextMsg) {
    const note = el('authContextNote');
    if (contextMsg) {
      note.textContent = contextMsg;
      note.hidden = false;
    } else {
      note.hidden = true;
    }
    setAuthMode(state.authenticated ? 'portal' : (mode || 'login'));
    if (!authDlg.open) authDlg.showModal();
  }

  function openAbstract(track) {
    if (track) el('abs-track').value = track;
    setStatus('abstractStatus');
    if (!state.authenticated) {
      state.afterAuthTrack = track || el('abs-track').value;
      openAuth('login', 'Sign in or create a conference account to submit your abstract.');
      return;
    }
    if (!state.user?.emailVerified) {
      state.afterAuthTrack = track || el('abs-track').value;
      openAuth('portal', 'Verify your email with the 6-digit code below before submitting an abstract.');
      setTimeout(() => el('verify-code')?.focus(), 20);
      return;
    }
    if (authDlg.open) authDlg.close();
    if (!absDlg.open) absDlg.showModal();
  }

  async function withdrawAbstract(id, btn) {
    btn.disabled = true;
    try {
      const res = await api.withdrawAbstract(id);
      applyPortalPayload(res.portal);
    } catch {
      btn.disabled = false;
    }
  }

  // Hacettepe email detection + affiliation auto-fill in signup
  let affilManuallyEdited = false;
  let affilAutoFilled = false;
  const regEmail = el('reg-email');
  const regAffil = el('reg-affiliation');
  const regHacettepeHint = el('regHacettepeHint');

  regAffil.addEventListener('input', () => {
    affilAutoFilled = false;
    affilManuallyEdited = regAffil.value.trim().length > 0;
  });

  regEmail.addEventListener('input', () => {
    const hacettepe = isHacettepeEmail(regEmail.value);
    if (hacettepe) {
      const domain = regEmail.value.trim().toLowerCase().split('@')[1];
      regHacettepeHint.textContent = `Hacettepe University email detected (@${domain}) — institutional verification enabled.`;
      regHacettepeHint.hidden = false;
      if (!affilManuallyEdited && !regAffil.value.trim()) {
        regAffil.value = 'Hacettepe University';
        affilAutoFilled = true;
      }
    } else {
      regHacettepeHint.hidden = true;
      if (affilAutoFilled && regAffil.value === 'Hacettepe University') {
        regAffil.value = '';
        affilAutoFilled = false;
      }
    }
  });

  // Show/hide password toggles
  document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = el(btn.dataset.togglePw);
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.setAttribute('aria-pressed', String(!showing));
      btn.textContent = showing ? 'Show' : 'Hide';
    });
  });

  document.querySelectorAll('[data-open-auth]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.afterAuthTrack = null;
      openAuth(btn.dataset.openAuth);
    });
  });

  document.querySelectorAll('[data-open-abstract]').forEach((btn) => {
    btn.addEventListener('click', () => openAbstract(btn.dataset.track || null));
  });

  el('authTabLogin').addEventListener('click', () => setAuthMode('login'));
  el('authTabRegister').addEventListener('click', () => setAuthMode('register'));

  function handleSignedInNavigation() {
    if (state.user && !state.user.emailVerified) {
      setAuthMode('portal');
      if (state.afterAuthTrack) {
        const note = el('authContextNote');
        note.textContent = 'Enter the 6-digit verification code sent to your email to continue to abstract submission.';
        note.hidden = false;
      }
      setTimeout(() => el('verify-code')?.focus(), 20);
      return;
    }

    if (state.afterAuthTrack) {
      const pending = state.afterAuthTrack;
      state.afterAuthTrack = null;
      openAbstract(pending);
      return;
    }

    setAuthMode('portal');
  }

  el('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    const btn = el('loginSubmitBtn');
    btn.disabled = true;
    setStatus('loginStatus', 'Signing in...');
    try {
      const payload = await api.login({
        email: el('login-email').value,
        password: el('login-password').value,
      });
      el('login-password').value = '';
      if (payload?.requires2FA) {
        state.pending2FA = {
          challengeToken: payload.challengeToken,
          email: payload.email,
          devPreviewCode: payload.devPreviewCode || '',
        };
        setAuthMode('login-2fa');
        return;
      }
      applyPortalPayload(payload);
      handleSignedInNavigation();
    } catch (err) {
      setStatus('loginStatus', err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  el('login2faBackBtn').addEventListener('click', () => {
    el('login-2fa-code').value = '';
    setAuthMode('login');
  });

  el('login2faForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.pending2FA || !e.currentTarget.reportValidity()) return;
    const btn = el('login2faSubmitBtn');
    const codeInput = el('login-2fa-code');
    btn.disabled = true;
    setStatus('login2faStatus', 'Verifying code...');
    try {
      const payload = await api.verifyLogin2FA({
        challengeToken: state.pending2FA.challengeToken,
        code: codeInput.value,
      });
      codeInput.value = '';
      applyPortalPayload(payload);
      handleSignedInNavigation();
    } catch (err) {
      setStatus('login2faStatus', err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  el('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    const btn = el('registerSubmitBtn');
    btn.disabled = true;
    setStatus('registerStatus', 'Creating account...');
    try {
      const payload = await api.register({
        fullName: el('reg-name').value,
        affiliation: el('reg-affiliation').value,
        email: el('reg-email').value,
        password: el('reg-password').value,
      });
      applyPortalPayload(payload);
      el('reg-password').value = '';
      handleSignedInNavigation();
    } catch (err) {
      setStatus('registerStatus', err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  el('verifySendBtn').addEventListener('click', async () => {
    const btn = el('verifySendBtn');
    btn.disabled = true;
    setStatus('verifyStatus', 'Sending verification code...');
    try {
      const res = await api.sendVerificationCode();
      state.devPreviewCode = res.devPreviewCode || '';
      renderVerificationAndSecurity();
      setStatus(
        'verifyStatus',
        res.devPreviewCode
          ? `Verification code generated for ${res.email}.`
          : `Verification code sent to ${res.email}.`,
      );
    } catch (err) {
      setStatus('verifyStatus', err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  el('verifyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    const btn = el('verifyConfirmBtn');
    const codeInput = el('verify-code');
    btn.disabled = true;
    setStatus('verifyStatus', 'Verifying code...');
    try {
      const res = await api.confirmVerificationCode(codeInput.value);
      codeInput.value = '';
      applyPortalPayload(res.portal);
      setStatus('verifyStatus', '');
      const note = el('authContextNote');
      if (note) note.hidden = true;
      if (state.afterAuthTrack) {
        const pending = state.afterAuthTrack;
        state.afterAuthTrack = null;
        openAbstract(pending);
      } else {
        setStatus(
          'regFormStatus',
          res.portal?.user?.isHacettepe
            ? 'Email verified. Hacettepe University Member status unlocked.'
            : 'Email verified. You can now submit abstracts and enable 2FA.',
        );
      }
    } catch (err) {
      setStatus('verifyStatus', err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  el('toggle2faCheckbox').addEventListener('change', async (e) => {
    const checkbox = e.currentTarget;
    const desired = checkbox.checked;
    checkbox.disabled = true;
    setStatus('twoFactorStatus', desired ? 'Enabling sign-in 2FA...' : 'Disabling sign-in 2FA...');
    try {
      const res = await api.toggleTwoFactor(desired);
      applyPortalPayload(res.portal);
      setStatus(
        'twoFactorStatus',
        res.twoFactorEnabled
          ? 'Sign-in email 2FA enabled.'
          : 'Sign-in email 2FA disabled.',
      );
    } catch (err) {
      checkbox.checked = !desired;
      setStatus('twoFactorStatus', err.message, true);
    } finally {
      checkbox.disabled = !state.user?.emailVerified;
    }
  });

  async function doSignOut() {
    try {
      await api.logout();
    } catch {}
    const note = el('authContextNote');
    if (note) note.hidden = true;
    el('login-2fa-code').value = '';
    el('verify-code').value = '';
    applyPortalPayload({ authenticated: false });
    if (authDlg.open) setAuthMode('login');
  }

  el('portalSignOutBtn').addEventListener('click', doSignOut);
  el('cardSignOutBtn').addEventListener('click', doSignOut);

  el('registrationForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const checked = document.querySelector('#registrationForm input[name="category"]:checked');
    if (!checked) {
      setStatus('regFormStatus', 'Please select a category.', true);
      return;
    }
    const btn = el('saveRegBtn');
    btn.disabled = true;
    setStatus('regFormStatus', 'Saving...');
    try {
      const res = await api.saveRegistration({
        category: checked.value,
        notes: el('reg-notes').value,
      });
      applyPortalPayload(res.portal);
      setStatus('regFormStatus', 'Registration details saved.');
    } catch (err) {
      setStatus('regFormStatus', err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  const bodyInput = el('abs-body');
  const countEl = el('abs-word-count');
  bodyInput.addEventListener('input', () => {
    const words = countWords(bodyInput.value);
    countEl.textContent = `${words} / 300 words`;
    countEl.classList.toggle('is-over', words > 300);
    bodyInput.setCustomValidity('');
  });

  el('abstractForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const words = countWords(bodyInput.value);
    if (words < 10 || words > 300) {
      bodyInput.setCustomValidity('Abstract text must be between 10 and 300 words.');
      bodyInput.reportValidity();
      return;
    }
    if (!e.currentTarget.reportValidity()) return;

    const fmt = document.querySelector('#abstractForm input[name="presentationFormat"]:checked');
    const btn = el('submitAbstractBtn');
    btn.disabled = true;
    setStatus('abstractStatus', 'Submitting abstract...');
    try {
      const res = await api.submitAbstract({
        track: el('abs-track').value,
        presentationFormat: fmt ? fmt.value : 'Oral Presentation',
        title: el('abs-title').value,
        authors: el('abs-authors').value,
        affiliation: el('abs-affil').value,
        keywords: el('abs-keywords').value,
        body: bodyInput.value,
      });
      applyPortalPayload(res.portal);
      setStatus('abstractStatus', `Submitted (${res.referenceCode}). View all submissions in your Account Portal.`);
      el('abs-title').value = '';
      el('abs-keywords').value = '';
      bodyInput.value = '';
      countEl.textContent = '0 / 300 words';
      countEl.classList.remove('is-over');
    } catch (err) {
      setStatus('abstractStatus', err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  api.getSession().then((session) => {
    if (session) applyPortalPayload(session);
  });
}
