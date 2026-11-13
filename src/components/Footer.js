import { CONFERENCE_META } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

export function Footer() {
  return `
<footer class="foot" id="contact">
  <div class="wrap">
    <div class="foot__grid">
      <div>
        <div class="logo-plate"><span class="brand__logo" role="img" aria-label="${escapeHtml(CONFERENCE_META.host)}"></span></div>
        <h3>Contact</h3>
        <h2>Questions about GC27?</h2>
        <p class="foot__note">Department of Chemistry · Hacettepe University. Secretariat correspondence details will be published on <strong>${escapeHtml(CONFERENCE_META.portalDomain)}</strong>.</p>
      </div>
      <div>
        <h3>Location</h3>
        <p>Hacettepe University<br>Beytepe Campus<br>06800 Ankara, Turkey</p>
      </div>
      <div>
        <h3>On this site</h3>
        <ul>
          <li><a href="#dates">Important Dates</a></li>
          <li><a href="#tracks">Focus Tracks</a></li>
          <li><a href="#speakers">Keynote Speakers</a></li>
          <li><a href="#registration">Registration &amp; Account</a></li>
          <li><a href="#top">Back to top ↑</a></li>
        </ul>
      </div>
    </div>

    <div class="foot__base">
      <span><b>${escapeHtml(CONFERENCE_META.host)}</b> · ${escapeHtml(CONFERENCE_META.code)} · ${escapeHtml(CONFERENCE_META.datesLabel)}</span>
      <span>Beytepe</span>
    </div>
  </div>
</footer>`;
}
