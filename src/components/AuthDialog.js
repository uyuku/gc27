import { ALL_REGISTRATION_CATEGORIES, DIETARY_OPTIONS, HACETTEPE_MEMBER_CATEGORY } from '../data/conference.js';
import { NAME_RULES, PASSWORD_RULES, REGISTRATION_RULES } from '../data/rules.js';
import { escapeHtml } from '../lib/dom.js';

function passwordField({ id, label, autocomplete, hint, minimum }) {
  const rules = minimum ? `minlength="${PASSWORD_RULES.min}" maxlength="${PASSWORD_RULES.max}"` : '';
  return `
      <div class="field">
        <label for="${id}">${label}</label>${hint ? `
        <span class="hint" id="${id}-hint">${hint}</span>` : ''}
        <div class="pw-wrap">
          <input type="password" id="${id}" autocomplete="${autocomplete}" ${rules} required${hint ? ` aria-describedby="${id}-hint"` : ''} data-error="${id}-err">
          <button type="button" class="pw-toggle" data-toggle-pw="${id}" aria-pressed="false" aria-label="Show password">Show</button>
        </div>
        <div class="error-msg" id="${id}-err">${minimum ? `Use at least ${PASSWORD_RULES.min} characters.` : 'Enter your password.'}</div>
      </div>`;
}

function codeField(id, label) {
  return `<input type="text" id="${id}" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="6-digit code" aria-label="${label}" required data-error="${id}-err">`;
}

const EMAIL_ATTRIBUTES = 'type="email" autocomplete="username" spellcheck="false" autocapitalize="none" maxlength="254" required';

export function AuthDialog() {
  const categories = ALL_REGISTRATION_CATEGORIES.map((category) => {
    const member = category === HACETTEPE_MEMBER_CATEGORY;
    return `
          <label class="radio-opt"${member ? ' id="hacettepeMemberOpt" hidden' : ''}><input type="radio" name="category" value="${escapeHtml(category)}" required><span>${escapeHtml(category)}</span></label>`;
  }).join('');
  const dietary = DIETARY_OPTIONS.map((option) => `<option>${escapeHtml(option)}</option>`).join('');

  return `
<dialog class="dlg dlg--narrow" id="auth-dialog" aria-labelledby="auth-dlg-title">
  <div class="dlg__head">
    <div>
      <p class="dlg__kicker" id="auth-dlg-kicker">Conference Portal</p>
      <h2 id="auth-dlg-title">Sign In</h2>
    </div>
    <button type="button" class="dlg__close" data-close-dialog aria-label="Close account window">×</button>
  </div>

  <div class="dlg__body">
    <p class="dlg__notice" id="authContextNote" role="status" hidden></p>

    <div class="auth-switch" id="authTabs" role="tablist" aria-label="Account access">
      <button type="button" role="tab" id="authTabLogin" aria-selected="true" aria-controls="loginForm">Sign In</button>
      <button type="button" role="tab" id="authTabRegister" aria-selected="false" aria-controls="registerForm" tabindex="-1">Create Account</button>
    </div>

    <form id="loginForm" class="form-stack" role="tabpanel" aria-labelledby="authTabLogin">
      <div class="field">
        <label for="login-email">Email address</label>
        <input id="login-email" ${EMAIL_ATTRIBUTES} data-error="login-email-err">
        <div class="error-msg" id="login-email-err">Enter a valid email address.</div>
      </div>${passwordField({ id: 'login-password', label: 'Password', autocomplete: 'current-password' })}
      <p class="form-status" id="loginStatus" role="status"></p>
      <div class="form-actions form-actions--split">
        <button type="button" class="text-btn" id="forgotBtn">Forgot password?</button>
        <button type="submit" class="btn btn--red">Sign In</button>
      </div>
    </form>

    <div class="verify-card" id="login2faBox" hidden>
      <p class="verify-card__desc" id="login2faDesc"></p>
      <p class="verify-preview" id="login2faPreview" hidden></p>
      <form id="login2faForm" class="verify-row">
        ${codeField('login-2fa-code', '6-digit sign-in code')}
        <button type="submit" class="btn btn--red btn--sm">Verify &amp; Sign In</button>
      </form>
      <div class="error-msg" id="login-2fa-code-err">Enter the 6 digits.</div>
      <p class="form-status" id="login2faStatus" role="status"></p>
      <button type="button" class="text-btn" id="login2faBackBtn">Back to sign in</button>
    </div>

    <form id="forgotForm" class="form-stack" hidden>
      <div class="field">
        <label for="forgot-email">Email address</label>
        <span class="hint" id="forgot-email-hint">We will send a 6-digit code to this address.</span>
        <input id="forgot-email" ${EMAIL_ATTRIBUTES} aria-describedby="forgot-email-hint" data-error="forgot-email-err">
        <div class="error-msg" id="forgot-email-err">Enter a valid email address.</div>
      </div>
      <p class="form-status" id="forgotStatus" role="status"></p>
      <div class="form-actions form-actions--split">
        <button type="button" class="text-btn" data-back-to-login>Back to sign in</button>
        <button type="submit" class="btn btn--red">Send Code</button>
      </div>
    </form>

    <form id="resetForm" class="form-stack" hidden>
      <p class="verify-preview" id="resetPreview" hidden></p>
      <div class="field">
        <label for="reset-code">Code from the email</label>
        ${codeField('reset-code', '6-digit password reset code')}
        <div class="error-msg" id="reset-code-err">Enter the 6 digits.</div>
      </div>${passwordField({ id: 'reset-password', label: 'New password', autocomplete: 'new-password', hint: `At least ${PASSWORD_RULES.min} characters.`, minimum: true })}
      <p class="form-status" id="resetStatus" role="status"></p>
      <div class="form-actions form-actions--split">
        <button type="button" class="text-btn" data-back-to-login>Back to sign in</button>
        <button type="submit" class="btn btn--red">Set New Password</button>
      </div>
    </form>

    <form id="registerForm" class="form-stack" role="tabpanel" aria-labelledby="authTabRegister" hidden>
      <div class="field">
        <label for="reg-name">Full name</label>
        <input type="text" id="reg-name" autocomplete="name" minlength="${NAME_RULES.min}" maxlength="${NAME_RULES.max}" required data-error="reg-name-err">
        <div class="error-msg" id="reg-name-err">Enter your full name.</div>
      </div>
      <div class="field">
        <label for="reg-email">Email address</label>
        <span class="hint" id="reg-email-hint">We will send a 6-digit code to confirm it. Hacettepe addresses can register as university members.</span>
        <input id="reg-email" ${EMAIL_ATTRIBUTES} aria-describedby="reg-email-hint" data-error="reg-email-err">
        <span class="domain-note" id="regHacettepeHint" role="status"></span>
        <div class="error-msg" id="reg-email-err">Enter an email address like name@domain.edu.</div>
      </div>
      <div class="field">
        <label for="reg-affiliation">University or institution</label>
        <input type="text" id="reg-affiliation" autocomplete="organization" minlength="2" maxlength="${REGISTRATION_RULES.affiliationMax}" required data-error="reg-affil-err">
        <div class="error-msg" id="reg-affil-err">Enter your institution or affiliation.</div>
      </div>${passwordField({ id: 'reg-password', label: 'Password', autocomplete: 'new-password', hint: `At least ${PASSWORD_RULES.min} characters.`, minimum: true })}
      <p class="form-status" id="registerStatus" role="status"></p>
      <div class="form-actions">
        <button type="submit" class="btn btn--red">Create Account</button>
      </div>
    </form>

    <div id="portalPanel" class="portal-panel" hidden>
      <div class="portal-user">
        <div>
          <strong id="portalDlgName"></strong>
          <p id="portalDlgMeta"></p>
        </div>
        <div class="portal-user__actions">
          <a class="btn btn--ink btn--sm" id="organizerLink" href="/admin" hidden>Organizer Panel</a>
          <button type="button" class="btn btn--ink btn--sm" id="portalSignOutBtn">Sign Out</button>
        </div>
      </div>

      <section class="verify-card" id="emailVerifyCard" aria-labelledby="verifyCardTitle" hidden>
        <h3 id="verifyCardTitle">Verify your email address</h3>
        <p class="verify-card__desc" id="verifyCardDesc"></p>
        <p class="verify-preview" id="verifyDevPreview" hidden></p>
        <form id="verifyForm" class="verify-row">
          ${codeField('verify-code', '6-digit email verification code')}
          <button type="submit" class="btn btn--red btn--sm">Verify Email</button>
        </form>
        <div class="error-msg" id="verify-code-err">Enter the 6 digits.</div>
        <p class="form-status" id="verifyStatus" role="status"></p>
        <button type="button" class="text-btn" id="verifySendBtn">Send a new code</button>
      </section>

      <section id="registrationPanel" aria-labelledby="registrationPanelTitle">
        <div class="portal-section-head">
          <h3 id="registrationPanelTitle">Conference registration</h3>
          <span class="status-tag" id="registrationStatusTag" hidden></span>
        </div>
        <div id="registrationView" hidden></div>
        <form id="registrationForm" class="form-stack">
          <fieldset class="radio-group">
            <legend>Category</legend>${categories}
          </fieldset>
          <div class="field-grid">
            <div class="field">
              <label for="rf-affiliation">Affiliation</label>
              <input type="text" id="rf-affiliation" autocomplete="organization" minlength="2" maxlength="${REGISTRATION_RULES.affiliationMax}" required data-error="rf-affiliation-err">
              <div class="error-msg" id="rf-affiliation-err">Enter your affiliation.</div>
            </div>
            <div class="field">
              <label for="rf-dietary">Dietary requirement</label>
              <select id="rf-dietary">${dietary}</select>
            </div>
          </div>
          <div class="field">
            <label for="rf-notes">Notes for the organizers (optional)</label>
            <input type="text" id="rf-notes" maxlength="${REGISTRATION_RULES.notesMax}">
          </div>
          <div class="form-actions">
            <button type="button" class="btn btn--ink btn--sm" id="cancelRegEditBtn" hidden>Cancel</button>
            <button type="submit" class="btn btn--red btn--sm" id="saveRegBtn">Register</button>
          </div>
        </form>
        <p class="form-status" id="regFormStatus" role="status"></p>
      </section>

      <section aria-labelledby="abstractsPanelTitle">
        <div class="portal-section-head">
          <h3 id="abstractsPanelTitle">Your abstracts</h3>
          <button type="button" class="btn btn--ink btn--sm" data-open-abstract>New Abstract</button>
        </div>
        <div class="portal-list" id="portalAbstractsList"></div>
        <p class="form-status" id="abstractsStatus" role="status"></p>
      </section>
    </div>
  </div>
</dialog>`;
}
