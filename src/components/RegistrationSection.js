export function RegistrationSection() {
  return `
<section class="doc" id="registration" aria-labelledby="reg-h">
  <div class="wrap doc__grid">
    <h2 class="doc__h" id="reg-h"><span class="doc__no">4</span>Registration &amp; account</h2>
    <div>
      <p class="doc__lead">Registration fee schedules and payment details will be published prior to early-bird opening. Create an account to submit abstracts and record your participation details.</p>

    <div class="portal-card" id="portalCard">
      <div class="portal-card__head">
        <h3 id="portalCardTitle">Conference Portal</h3>
        <span class="portal-status-text" id="portalSignedState" hidden>Signed in</span>
      </div>
      <div id="portalLoggedOutView">
        <p>Sign in with your conference credentials or register a new account to submit and manage abstracts.</p>
        <div class="portal-card__actions">
          <button type="button" class="cbtn cbtn--solid" data-open-auth="login">Sign In</button>
          <button type="button" class="cbtn" data-open-auth="register">Create Account</button>
        </div>
      </div>
      <div id="portalLoggedInView" hidden>
        <dl class="portal-summary">
          <div><dt>Participant</dt><dd id="portalUserName">—</dd></div>
          <div><dt>Affiliation</dt><dd id="portalUserAffil">—</dd></div>
          <div><dt>Email Status</dt><dd id="portalEmailState">Pending verification</dd></div>
          <div id="portalHacettepeRow" hidden><dt>Hacettepe Mail</dt><dd id="portalHacettepeState">—</dd></div>
          <div><dt>Registration</dt><dd id="portalRegState">Pending selection</dd></div>
          <div><dt>Submitted Abstracts</dt><dd id="portalAbsCount">0</dd></div>
        </dl>
        <div class="portal-card__actions">
          <button type="button" class="cbtn cbtn--solid" data-open-auth="portal">Manage Account</button>
          <button type="button" class="cbtn" id="cardSignOutBtn">Sign Out</button>
        </div>
      </div>
    </div>
    </div>
  </div>
</section>`;
}
