import { CONFERENCE_META } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

export function Hero() {
  const m = CONFERENCE_META;
  return `
<section class="hero2" aria-labelledby="main-content">
  <div class="wrap hero2__grid">
    <div>
      <h1 id="main-content" tabindex="-1">Green Chemistry &amp; Sustainable Technologies</h1>
      <dl class="facts">
        <div><dt>Event</dt><dd>2nd International Conference, ${escapeHtml(m.code)}</dd></div>
        <div><dt>Date</dt><dd>${escapeHtml(m.datesLabel)}</dd></div>
        <div><dt>Venue</dt><dd>${escapeHtml(m.campus)}</dd></div>
        <div><dt>Abstracts due</dt><dd>${escapeHtml(m.abstractDeadlineLabel)}</dd></div>
      </dl>
      <div class="hero2__cta">
        <button type="button" class="cbtn cbtn--solid" data-open-abstract>Submit Abstract</button>
        <button type="button" class="cbtn" id="heroAuthBtn" data-open-auth="register">Sign In / Register</button>
      </div>
    </div>
    <figure class="fig">
      <picture>
        <source type="image/webp" srcset="/assets/photos/beytepe-ridge-960.webp 960w, /assets/photos/beytepe-ridge-1920.webp 1920w" sizes="(max-width: 820px) 100vw, 40vw">
        <img src="/assets/photos/beytepe-ridge-960.jpg" alt="Forested ridge on the Beytepe Campus" width="1920" height="1440" fetchpriority="high" decoding="async">
      </picture>
      <figcaption><b>Fig. 1</b> ${escapeHtml(m.campus)}</figcaption>
    </figure>
  </div>
</section>`;
}
