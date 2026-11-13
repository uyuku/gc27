import { HACETTEPE_MEMBER_CATEGORY, REGISTRATION_CATEGORIES } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

export function AuthDialog() {
  const categoryRadios = REGISTRATION_CATEGORIES.map(
    (category, idx) => `
          <label class="radio-opt"><input type="radio" name="category" value="${escapeHtml(category)}"${idx === 0 ? ' required' : ''}><span>${escapeHtml(category)}</span></label>`,
  ).join('');

  const hacettepeRadio = `
          <label class="radio-opt" id="hacettepeMemberOpt" hidden><input type="radio" name="category" value="${escapeHtml(HACETTEPE_MEMBER_CATEGORY)}"><span>${escapeHtml(HACETTEPE_MEMBER_CATEGORY)}</span></label>`;

  return `
<dialog class="dlg dlg--narrow" id="auth-dialog" closedby="any" aria-labelledby="auth-dlg-title">
  <div class="dlg__head">
    <div>
      <p class="dlg__kicker" id="auth-dlg-kicker">Conference Portal</p>
      <h2 id="auth-dlg-title">Sign In</h2>
    </div>
    <form method="dialog">
      <button type="submit" value="close" class="dlg__close" aria-label="Close account modal">×</button>
    </form>
  </div>

  <div class="dlg__body">
    <p class="dlg__notice dlg__notice--warn" id="authOfflineNotice" hidden>
      Local backend required for authentication: start the server with <code>node server.mjs</code> and open <code>http://127.0.0.1:3000</code>.
    </p>
    <p class="dlg__notice" id="authContextNote" hidden></p>

    <div class="auth-switch" id="authTabs" role="tablist" aria-label="Account access">
      <button type="button" role="tab" id="authTabLogin" aria-selected="true" aria-controls="loginForm">Sign In</button>
      <button type="button" role="tab" id="authTabRegister" aria-selected="false" aria-controls="registerForm">Create Account</button>
    </div>

    <form id="loginForm" class="form-stack" action="/api/auth/login" method="post" aria-labelledby="authTabLogin">
      <div class="field">
        <label for="login-email">Email address</label>
        <input type="email" id="login-email" name="email" autocomplete="username" spellcheck="false" autocorrect="off" autocapitalize="none" enterkeyhint="next" required autofocus data-error="login-email-err">
        <div class="error-msg" id="login-email-err">Enter a valid email address.</div>
      </div>

      <div class="field">
        <label for="login-password">Password</label>
        <div class="pw-wrap">
          <input type="password" id="login-password" name="password" autocomplete="current-password" enterkeyhint="done" required data-error="login-password-err">
          <button type="button" class="pw-toggle" data-toggle-pw="login-password" aria-pressed="false" aria-label="Show password">Show</button>
        </div>
        <div class="error-msg" id="login-password-err">Enter your password.</div>
      </div>

      <p class="form-status" id="loginStatus" role="status"></p>
      <div class="form-actions">
        <button type="submit" class="btn btn--red" id="loginSubmitBtn">Sign In</button>
      </div>
    </form>

    <div class="login-2fa-box" id="login2faBox" hidden>
      <div class="verify-card__head">
        <strong>Two-Factor Sign-In Verification</strong>
        <button type="button" class="btn btn--ink btn--sm" id="login2faBackBtn">Back</button>
      </div>
      <p class="verify-card__desc" id="login2faDesc">Enter the 6-digit verification code sent to your email to finish signing in.</p>
      <p class="verify-preview" id="login2faPreview" hidden></p>
      <form id="login2faForm" class="verify-row" action="/api/auth/login/2fa" method="post">
        <input type="text" id="login-2fa-code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="6-digit code" aria-label="6-digit sign-in verification code" required data-error="login-2fa-err">
        <button type="submit" class="btn btn--red btn--sm" id="login2faSubmitBtn">Verify &amp; Sign In</button>
      </form>
      <div class="error-msg" id="login-2fa-err">Enter a 6-digit numeric code.</div>
      <p class="form-status" id="login2faStatus" role="status"></p>
    </div>

    <form id="registerForm" class="form-stack" action="/api/auth/register" method="post" aria-labelledby="authTabRegister" hidden>
      <div class="field">
        <label for="reg-name">Full name</label>
        <input type="text" id="reg-name" name="fullName" autocomplete="name" enterkeyhint="next" minlength="2" maxlength="120" required data-error="reg-name-err">
        <div class="error-msg" id="reg-name-err">Enter your full name.</div>
      </div>

      <div class="field">
        <label for="reg-affiliation">University or Institution</label>
        <input type="text" id="reg-affiliation" name="affiliation" autocomplete="organization" enterkeyhint="next" minlength="2" maxlength="180" required data-error="reg-affil-err">
        <div class="error-msg" id="reg-affil-err">Enter your institution or affiliation.</div>
      </div>

      <div class="field">
        <label for="reg-email">Email address</label>
        <span class="hint" id="reg-email-hint">All accounts verify by 6-digit email code before submitting abstracts; @hacettepe.edu.tr emails unlock Hacettepe member status.</span>
        <input type="email" id="reg-email" name="email" autocomplete="username" spellcheck="false" autocorrect="off" autocapitalize="none" enterkeyhint="next" aria-describedby="reg-email-hint" required data-error="reg-email-err">
        <span class="domain-note" id="regHacettepeHint" hidden></span>
        <div class="error-msg" id="reg-email-err">Enter an email address in the format name@domain.edu.</div>
      </div>

      <div class="field">
        <label for="reg-password">Password</label>
        <span class="hint" id="reg-password-hint">At least 8 characters.</span>
        <div class="pw-wrap">
          <input type="password" id="reg-password" name="password" autocomplete="new-password" minlength="8" maxlength="128" enterkeyhint="done" aria-describedby="reg-password-hint" required data-error="reg-password-err">
          <button type="button" class="pw-toggle" data-toggle-pw="reg-password" aria-pressed="false" aria-label="Show password">Show</button>
        </div>
        <div class="error-msg" id="reg-password-err">Password must be at least 8 characters.</div>
      </div>

      <p class="form-status" id="registerStatus" role="status"></p>
      <div class="form-actions">
        <button type="submit" class="btn btn--red" id="registerSubmitBtn">Create Account</button>
      </div>
    </form>

    <div id="portalPanel" class="form-stack" hidden>
      <div class="portal-item portal-item--summary">
        <div class="portal-item__top">
          <div class="portal-user-head">
            <strong id="portalDlgName">Participant</strong>
            <span class="portal-badge" id="portalEmailBadge">Email Unverified</span>
            <span class="portal-badge" id="portalHacettepeBadge" hidden></span>
          </div>
          <button type="button" class="btn btn--ink btn--sm" id="portalSignOutBtn">Sign Out</button>
        </div>
        <p id="portalDlgMeta"></p>
      </div>

      <div class="verify-card" id="emailVerifyCard" hidden>
        <div class="verify-card__head">
          <strong id="verifyCardTitle">Verify Your Email Address</strong>
          <button type="button" class="btn btn--ink btn--sm" id="verifySendBtn">Resend Code</button>
        </div>
        <p class="verify-card__desc" id="verifyCardDesc">Enter the 6-digit verification code sent to your email address to enable abstract submissions and security settings.</p>
        <p class="verify-preview" id="verifyDevPreview" hidden></p>
        <form id="verifyForm" class="verify-row" action="/api/auth/verify-email/confirm" method="post">
          <input type="text" id="verify-code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="6-digit code" aria-label="6-digit email verification code" required data-error="verify-code-err">
          <button type="submit" class="btn btn--red btn--sm" id="verifyConfirmBtn">Verify Email</button>
        </form>
        <div class="error-msg" id="verify-code-err">Enter a 6-digit numeric code.</div>
        <p class="form-status" id="verifyStatus" role="status"></p>
      </div>

      <div class="security-panel" id="portalSecurityBox" hidden>
        <label class="switch-row" for="toggle2faCheckbox">
          <input type="checkbox" id="toggle2faCheckbox">
          <span>
            <span class="switch-row__title">Require 6-digit email code (2FA) on sign-in</span>
            <span class="hint">When enabled, signing in sends a one-time 6-digit code to your verified email address.</span>
          </span>
        </label>
        <p class="form-status" id="twoFactorStatus" role="status"></p>
      </div>

      <form id="registrationForm" class="form-stack form-stack--compact" action="/api/registration" method="post">
        <fieldset class="radio-group">
          <legend>Registration category</legend>${hacettepeRadio}${categoryRadios}
        </fieldset>

        <div class="field">
          <label for="reg-notes">Participation notes (optional)</label>
          <input type="text" id="reg-notes" name="notes" maxlength="300" placeholder="Optional note for organizers">
        </div>

        <p class="form-status" id="regFormStatus" role="status"></p>
        <div class="form-actions">
          <button type="submit" class="btn btn--solid-ink btn--sm" id="saveRegBtn">Save Registration</button>
        </div>
      </form>

      <div>
        <div class="portal-section-head">
          <h3>Submitted Abstracts</h3>
          <button type="button" class="btn btn--red btn--sm" data-open-abstract>+ Submit Abstract</button>
        </div>
        <div class="portal-list" id="portalAbstractsList"></div>
      </div>
    </div>
  </div>
</dialog>`;
}
