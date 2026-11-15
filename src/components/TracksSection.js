import { FOCUS_TRACKS } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

export function TracksSection() {
  const rows = FOCUS_TRACKS.map(
    (t) => `
      <li><button type="button" class="trk" data-open-abstract data-track="${escapeHtml(t.value)}"><span class="trk__n">${escapeHtml(t.num)}</span><span class="trk__t">${escapeHtml(t.title)}</span><span class="trk__a" aria-hidden="true">→</span></button></li>`,
  ).join('');
  return `
<section class="doc" id="tracks" aria-labelledby="tracks-h">
  <div class="wrap doc__grid">
    <h2 class="doc__h" id="tracks-h"><span class="doc__no">2</span>Focus tracks</h2>
    <div>
      <p class="doc__lead">Select a conference track below to prepare and submit your abstract.</p>
      <ol class="trks">${rows}
      </ol>
    </div>
  </div>
</section>`;
}
