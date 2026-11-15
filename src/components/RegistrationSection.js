export function RegistrationSection() {
  return `
<section class="sec reg" id="registration" aria-labelledby="reg-h">
  <picture class="sec-photo sec-photo--library" aria-hidden="true">
    <source type="image/webp" srcset="/assets/photos/beytepe-library-960.webp 960w, /assets/photos/beytepe-library-1920.webp 1920w" sizes="100vw">
    <img class="sec-photo__img" src="/assets/photos/beytepe-library-1920.jpg" srcset="/assets/photos/beytepe-library-960.jpg 960w, /assets/photos/beytepe-library-1920.jpg 1920w" sizes="100vw" alt="" width="1920" height="1079" decoding="async">
  </picture>
  <div class="wrap reg__grid">
    <div>
      <p class="kicker">Registration</p>
      <h2 id="reg-h">Registration &amp; Account</h2>
      <p class="reg__lead">Registration fee schedules and payment details will be published prior to early-bird opening. Create an account to submit abstracts and record your participation details.</p>
    </div>

    <div class="portal-card" id="portalCard">
      <div class="portal-card__head">
        <h3 id="portalCardTitle">Conference Portal</h3>
        <span class="portal-status-text" id="portalSignedState" hidden>Signed in</span>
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
          <div><dt>Registration</dt><dd id="portalRegState">Pending selection</dd></div>
          <div><dt>Submitted Abstracts</dt><dd id="portalAbsCount">0</dd></div>
        </dl>
        <div class="portal-card__actions">
          <button type="button" class="btn btn--solid-ink btn--sm" data-open-auth="portal">Manage Account</button>
          <button type="button" class="btn btn--ink btn--sm" id="cardSignOutBtn">Sign Out</button>
        </div>
      </div>
    </div>
  </div>
</section>`;
}
