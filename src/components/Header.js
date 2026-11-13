import { CONFERENCE_META, NAV_LINKS } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

export function Header() {
  const navItems = NAV_LINKS.map(
    (link) => `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`,
  ).join('\n        ');

  return `
<a class="skip-link" href="#main-content">Skip to main content</a>

<header class="site">
  <div class="wrap site__in">
    <a class="brand" href="#top" aria-label="${escapeHtml(CONFERENCE_META.code)}, ${escapeHtml(CONFERENCE_META.host)}">
      <span class="brand__logo" role="img" aria-label="${escapeHtml(CONFERENCE_META.host)}"></span>
      <span class="brand__sep" aria-hidden="true"></span>
      <span class="brand__gc">${escapeHtml(CONFERENCE_META.code)}</span>
    </a>
    <button class="menu-btn" type="button" id="menuBtn" aria-expanded="false" aria-controls="nav">Menu</button>
    <nav class="nav" id="nav" aria-label="Primary">
      <div class="nav__links">
        ${navItems}
      </div>
      <div class="nav__actions">
        <button type="button" class="nav__linkbtn" id="navAccountBtn" data-open-auth="login">Sign In</button>
        <button type="button" class="btn btn--red btn--sm" data-open-abstract>Submit Abstract</button>
      </div>
    </nav>
  </div>
</header>`;
}
