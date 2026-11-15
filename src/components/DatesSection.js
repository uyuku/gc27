import { IMPORTANT_DATES } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

export function DatesSection() {
  const rows = IMPORTANT_DATES.map(
    (d) => `
      <li><span class="sched__d">${escapeHtml(d.day)} ${escapeHtml(d.month)}</span><span class="sched__w">${escapeHtml(d.label)}</span></li>`,
  ).join('');
  return `
<section class="doc" id="dates" aria-labelledby="dates-h">
  <div class="wrap doc__grid">
    <h2 class="doc__h" id="dates-h"><span class="doc__no">1</span>Important dates</h2>
    <ol class="sched">${rows}
    </ol>
  </div>
</section>`;
}
