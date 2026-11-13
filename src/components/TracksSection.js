import { FOCUS_TRACKS } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';
import { renderContours } from '../lib/contours.js';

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
      <p>Select a conference track to prepare and submit your abstract.</p>
      <button type="button" class="btn btn--line" data-open-abstract>Submit Abstract <span aria-hidden="true">→</span></button>
    </div>

    <ol class="tlist">${items}
    </ol>
  </div>
</section>`;
}

export function initTracksContours() {
  renderContours(document.getElementById('tracksContours'), {
    rings: 6,
    cx: 160,
    cy: 430,
    baseR: 250,
    stepR: 130,
    squeeze: 0.62,
    seedStep: 0.45,
    stroke: '#A3DBAB',
    baseOpacity: 0.12,
    stepOpacity: 0.015,
    wobble1: 0.09,
    wobble2: 0.04,
  });
}
