import { IMPORTANT_DATES } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

export function DatesSection() {
  const items = IMPORTANT_DATES.map(
    (d) => `
      <li>
        <span class="d-n">${escapeHtml(d.num)}</span>
        <span class="d-day">${escapeHtml(d.day)}</span><span class="d-month">${escapeHtml(d.month)}</span>
        <p class="d-what">${escapeHtml(d.label)}</p>
      </li>`,
  ).join('');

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
