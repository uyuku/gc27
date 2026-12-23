/** Registration card of the full-stack edition. portalController keeps it in step with the account. */
export function PortalCard() {
  return `
    <div class="portal-card" id="portalCard">
      <div class="portal-card__head">
        <h3>Conference Portal</h3>
        <span class="portal-badge" id="portalBadge">Not signed in</span>
      </div>
      <div id="portalLoggedOutView">
        <p class="portal-card__text">Sign in, or create an account, to register and to submit and manage your abstracts.</p>
        <div class="portal-card__actions">
          <button type="button" class="btn btn--solid-ink btn--sm" data-open-auth="login">Sign In</button>
          <button type="button" class="btn btn--ink btn--sm" data-open-auth="register">Create Account</button>
        </div>
      </div>
      <div id="portalLoggedInView" hidden>
        <dl class="portal-summary" id="portalSummary"></dl>
        <div class="portal-card__actions">
          <button type="button" class="btn btn--solid-ink btn--sm" data-open-auth="portal">Manage Account</button>
          <button type="button" class="btn btn--ink btn--sm" data-open-abstract>Submit Abstract</button>
          <button type="button" class="btn btn--ink btn--sm" id="cardSignOutBtn">Sign Out</button>
        </div>
      </div>
    </div>`;
}
