import { FOCUS_TRACKS } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

export function TracksSection() {
  const items = FOCUS_TRACKS.map(
    (track) => `
      <li>
        <button type="button" class="track-row" data-open-abstract data-track="${escapeHtml(track.value)}">
          <span class="n">${escapeHtml(track.num)}</span>
          <span class="t">${escapeHtml(track.title)}</span>
          <span class="a" aria-hidden="true">→</span>
        </button>
      </li>`,
  ).join('');

  return `
<section class="sec tracks" id="tracks" aria-labelledby="tracks-h">
  <div class="sec-topo-wrap" aria-hidden="true">
    <svg class="sec-topo" id="tracksContours" viewBox="0 0 1440 860" preserveAspectRatio="xMidYMid slice"></svg>
  </div>
  <div class="wrap tracks__grid">
    <div class="tracks__side">
      <p class="kicker">Call for papers</p>
      <h2 id="tracks-h">Focus tracks</h2>
      <p>Select a conference track below to prepare and submit your abstract.</p>
    </div>

    <ol class="tlist">${items}
    </ol>
  </div>
</section>`;
}
