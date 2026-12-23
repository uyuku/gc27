import { FOCUS_TRACKS } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

const TRACK_ICONS = {
  '01': '<svg viewBox="0 0 24 24"><path d="M9 3h6"/><path d="M10 3v5.2L4.8 17.6A2 2 0 0 0 6.5 20.5h11a2 2 0 0 0 1.7-2.9L14 8.2V3"/><path d="M8.5 14.5c1.8-.4 3.2.2 4 1.5"/><path d="M12.5 16c.8-1.3 2.2-1.9 3.8-1.5"/></svg>',
  '02': '<svg viewBox="0 0 24 24"><path d="M12 2v14"/><path d="M8.5 2h7"/><path d="M5 6h14v10a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5z"/><path d="M5 11h4"/><path d="M15 11h4"/><path d="M8.5 16.5 12 15l3.5 1.5"/></svg>',
  '03': '<svg viewBox="0 0 24 24"><path d="M5 19C3.5 10 9 4 20 4c.5 11-5.5 16.5-15 15z"/><path d="M3 21 14.5 9.5"/><path d="M9.2 14.8V10.5"/><path d="M12 12h3.8"/></svg>',
  '04': '<svg viewBox="0 0 24 24"><polygon points="12 2 20 7 20 17 12 22 4 17 4 7"/><path d="M13 7l-3.5 5H13l-2 5"/></svg>',
  '05': '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 0-15.5-6.3L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 15.5 6.3L21 16"/><path d="M21 21v-5h-5"/></svg>',
  '06': '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5a2.5 2.5 0 0 1 2.5 2z"/></svg>',
  '07': '<svg viewBox="0 0 24 24"><path d="M3 21h18"/><path d="M6 21v-6"/><path d="M11 21V11"/><path d="M16 21v-8"/><path d="M4 9.5 10 5l4 3 6-5"/><path d="M16 3h4v4"/></svg>',
};

/** `intro` is one sentence from the edition file. */
export function TracksSection({ intro }) {
  const items = FOCUS_TRACKS.map(
    (track) => `
      <li>
        <button type="button" class="track-row" data-submit-track="${escapeHtml(track.value)}">
          <span class="track-icon" aria-hidden="true">${TRACK_ICONS[track.num] || ''}</span>
          <span class="t">${escapeHtml(track.title)}</span>
          <span class="a" aria-hidden="true">→</span>
        </button>
      </li>`,
  ).join('');

  return `
<section class="sec tracks" id="tracks" aria-labelledby="tracks-h">
  <div class="wrap tracks__grid">
    <div class="tracks__side">
      <p class="kicker">Call for papers</p>
      <h2 id="tracks-h">Focus tracks</h2>
      <p class="tracks__intro">${escapeHtml(intro)}</p>
      <button type="button" class="btn btn--line" data-submit-track="">Submit Abstract</button>
    </div>

    <ol class="tlist">${items}
    </ol>
  </div>
</section>`;
}
