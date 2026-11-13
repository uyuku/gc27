import { renderContours } from '../lib/contours.js';

export function RegistrationSection() {
  return `
<section class="sec reg" id="registration" aria-labelledby="reg-h">
  <div class="sec-topo-wrap" aria-hidden="true">
    <svg class="sec-topo" id="regContours" viewBox="0 0 1440 680" preserveAspectRatio="xMidYMid slice"></svg>
  </div>
  <div class="wrap reg__grid">
    <div>
      <p class="kicker">Registration</p>
      <h2 id="reg-h">Registration &amp; Account</h2>
      <p class="reg__lead">Registration fee schedules and payment details will be published prior to early-bird opening. Create an account to submit abstracts and record your participation details.</p>
    </div>

    <div class="portal-card" id="portalCard">
      <div class="portal-card__head">
        <h3 id="portalCardTitle">Conference Portal</h3>
        <span class="portal-badge" id="portalBadge">Not signed in</span>
      </div>
      <div id="portalLoggedOutView">
        <p>Sign in with your conference credentials or register a new account to submit and manage abstracts.</p>
        <div class="portal-card__actions">
          <button type="button" class="btn btn--solid-ink btn--sm" data-open-auth="login">Sign In</button>
          <button type="button" class="btn btn--ink btn--sm" data-open-auth="register">Create Account</button>
        </div>
      </div>
      <div id="portalLoggedInView" hidden>
        <dl class="portal-summary">
          <div><dt>Participant</dt><dd id="portalUserName">—</dd></div>
          <div><dt>Affiliation</dt><dd id="portalUserAffil">—</dd></div>
          <div><dt>Email Status</dt><dd id="portalEmailState">Pending verification</dd></div>
          <div id="portalHacettepeRow" hidden><dt>Hacettepe Mail</dt><dd id="portalHacettepeState">—</dd></div>
          <div><dt>Sign-In 2FA</dt><dd id="portal2faState">Off</dd></div>
          <div><dt>Registration</dt><dd id="portalRegState">Pending selection</dd></div>
          <div><dt>Submitted Abstracts</dt><dd id="portalAbsCount">0</dd></div>
        </dl>
        <div class="portal-card__actions">
          <button type="button" class="btn btn--red btn--sm" data-open-abstract>Submit Abstract</button>
          <button type="button" class="btn btn--ink btn--sm" data-open-auth="portal">Manage Account</button>
          <button type="button" class="btn btn--ink btn--sm" id="cardSignOutBtn">Sign Out</button>
        </div>
      </div>
    </div>
  </div>
</section>`;
}

export function initRegContours() {
  renderContours(document.getElementById('regContours'), {
    rings: 6,
    cx: 1280,
    cy: 340,
    baseR: 220,
    stepR: 118,
    squeeze: 0.62,
    seedStep: 0.55,
    stroke: '#0E2A1D',
    baseOpacity: 0.11,
    stepOpacity: 0.014,
    wobble1: 0.08,
    wobble2: 0.035,
  });
}
