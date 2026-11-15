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
  <picture class="sec-photo sec-photo--valley" aria-hidden="true">
    <source type="image/webp" srcset="/assets/photos/beytepe-valley-960.webp 960w, /assets/photos/beytepe-valley-1920.webp 1920w" sizes="100vw">
    <img class="sec-photo__img" src="/assets/photos/beytepe-valley-1920.jpg" srcset="/assets/photos/beytepe-valley-960.jpg 960w, /assets/photos/beytepe-valley-1920.jpg 1920w" sizes="100vw" alt="" width="1920" height="1440" decoding="async">
  </picture>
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
