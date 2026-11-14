import { SPEAKER_NOTICES } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

export function SpeakersSection() {
  const cols = SPEAKER_NOTICES.map(
    (item) => `
      <div class="notice-col">
        <h3>${escapeHtml(item.heading)}</h3>
        <p>${escapeHtml(item.copy)}</p>
      </div>`,
  ).join('');

  return `
<section class="sec speakers" id="speakers" aria-labelledby="sp-h">
  <div class="sec-topo-wrap" aria-hidden="true">
    <svg class="sec-topo" id="speakersArt" viewBox="0 0 1440 520" preserveAspectRatio="xMidYMid slice"></svg>
  </div>
  <div class="wrap">
    <p class="kicker">Keynote speakers &amp; programme</p>
    <h2 id="sp-h">To be announced</h2>

    <div class="speakers__note">${cols}
    </div>
  </div>
</section>`;
}
