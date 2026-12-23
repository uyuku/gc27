import { CONFERENCE_META } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

/** The secretariat address, or an honest note while the organizers have not supplied one. */
export function contactSentence() {
  const { contactEmail, portalDomain } = CONFERENCE_META;
  return contactEmail
    ? `Write to the secretariat at <a href="mailto:${escapeHtml(contactEmail)}">${escapeHtml(contactEmail)}</a>.`
    : `Secretariat contact details will be published on <strong>${escapeHtml(portalDomain)}</strong>.`;
}

export function Footer({ registrationLabel }) {
  const { host, department, addressLines, code, datesLabel } = CONFERENCE_META;
  return `
<footer class="foot" id="contact">
  <div class="wrap">
    <div class="foot__grid">
      <div>
        <div class="logo-plate"><span class="brand__logo" role="img" aria-label="${escapeHtml(host)}"></span></div>
        <h2>Questions about ${escapeHtml(code)}?</h2>
        <p class="foot__note">${escapeHtml(department)}, ${escapeHtml(host)}. ${contactSentence()}</p>
      </div>
      <div>
        <h3>Location</h3>
        <p>${addressLines.map(escapeHtml).join('<br>')}</p>
      </div>
      <nav aria-label="Footer">
        <h3>On this site</h3>
        <ul>
          <li><a href="#dates">Important Dates</a></li>
          <li><a href="#tracks">Focus Tracks</a></li>
          <li><a href="#speakers">Keynote Speakers</a></li>
          <li><a href="#registration">${escapeHtml(registrationLabel)}</a></li>
          <li><a href="#top">Back to top</a></li>
        </ul>
      </nav>
    </div>

    <div class="foot__base">
      <span><b>${escapeHtml(host)}</b> · ${escapeHtml(code)} · ${escapeHtml(datesLabel)}</span>
    </div>
  </div>
</footer>`;
}
