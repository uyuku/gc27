import { CONFERENCE_META, NAV_LINKS } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

/** `actions` is trusted markup from the edition file. */
export function Header({ actions }) {
  const navItems = NAV_LINKS.map(
    (link) => `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`,
  ).join('\n        ');

  return `
<a class="skip-link" href="#main-content">Skip to main content</a>

<header class="site">
  <div class="wrap site__in">
    <a class="brand" href="#top" aria-label="${escapeHtml(CONFERENCE_META.code)}, ${escapeHtml(CONFERENCE_META.host)}">
      <span class="brand__logo" aria-hidden="true"></span>
      <span class="brand__sep" aria-hidden="true"></span>
      <span class="brand__gc" aria-hidden="true">${escapeHtml(CONFERENCE_META.code)}</span>
    </a>
    <button class="menu-btn" type="button" id="menuBtn" aria-expanded="false" aria-controls="nav">Menu</button>
    <nav class="nav" id="nav" aria-label="Primary">
      <div class="nav__links">
        ${navItems}
      </div>
      <div class="nav__actions">${actions}
      </div>
    </nav>
  </div>
</header>`;
}
