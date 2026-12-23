import { IMPORTANT_DATES } from '../data/conference.js';
import { dateStates } from '../data/rules.js';
import { escapeHtml } from '../lib/dom.js';

const STATE_LABELS = { past: 'Passed', next: 'Next', upcoming: '' };

export function DatesSection(now = Date.now()) {
  const states = dateStates(now);
  const items = IMPORTANT_DATES.map((date, index) => {
    const state = states[index];
    const label = STATE_LABELS[state];
    return `
      <li class="is-${state}">
        <span class="d-n">${escapeHtml(date.num)}${label ? ` <span class="d-state">${label}</span>` : ''}</span>
        <time class="d-date" datetime="${escapeHtml(date.iso)}"><span class="d-day">${escapeHtml(date.day)}</span> <span class="d-month">${escapeHtml(date.month)}</span></time>
        <p class="d-what">${escapeHtml(date.label)}</p>
      </li>`;
  }).join('');

  return `
<section class="sec dates-sec" id="dates" aria-labelledby="dates-h">
  <div class="wrap">
    <p class="kicker">Schedule &amp; deadlines</p>
    <h2 id="dates-h">Important dates</h2>

    <ol class="dates">${items}
    </ol>
  </div>
</section>`;
}
