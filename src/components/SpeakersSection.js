import { SPEAKER_NOTICES } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

export function SpeakersSection() {
  const cols = SPEAKER_NOTICES.map(
    (n) => `
      <div class="note"><h3>${escapeHtml(n.heading)}</h3><p>${escapeHtml(n.copy)}</p></div>`,
  ).join('');
  return `
<section class="doc" id="speakers" aria-labelledby="sp-h">
  <div class="wrap doc__grid">
    <h2 class="doc__h" id="sp-h"><span class="doc__no">3</span>Speakers &amp; programme</h2>
    <div class="notes">${cols}
    </div>
  </div>
</section>`;
}
