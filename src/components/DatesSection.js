import { IMPORTANT_DATES } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

export function DatesSection() {
  const items = IMPORTANT_DATES.map(
    (d) => `
      <li>
        <span class="d-day">${escapeHtml(d.day)}</span><span class="d-month">${escapeHtml(d.month)}</span>
        <p class="d-what">${escapeHtml(d.label)}</p>
      </li>`,
  ).join('');

  return `
<section class="sec dates-sec" id="dates" aria-labelledby="dates-h">
  <picture class="sec-photo sec-photo--amfi" aria-hidden="true">
    <source type="image/webp" srcset="/assets/photos/beytepe-amfi-960.webp 960w, /assets/photos/beytepe-amfi-1920.webp 1920w" sizes="100vw">
    <img class="sec-photo__img" src="/assets/photos/beytepe-amfi-1920.jpg" srcset="/assets/photos/beytepe-amfi-960.jpg 960w, /assets/photos/beytepe-amfi-1920.jpg 1920w" sizes="100vw" alt="" width="1920" height="1440" decoding="async">
  </picture>
  <div class="wrap">
    <p class="kicker">Schedule &amp; deadlines</p>
    <h2 id="dates-h">Important dates</h2>
    <ol class="dates">${items}
    </ol>
  </div>
</section>`;
}
