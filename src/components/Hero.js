import { CONFERENCE_META } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';
import { renderContours } from '../lib/contours.js';

export function Hero() {
  const metaLine = `${CONFERENCE_META.datesLabel} · ${CONFERENCE_META.host}, ${CONFERENCE_META.campus.replace(', Turkey', '')}`;

  return `
<section class="hero" aria-labelledby="main-content">
  <picture class="hero__media" aria-hidden="true">
    <source type="image/webp" srcset="/assets/photos/beytepe-ridge-960.webp 960w, /assets/photos/beytepe-ridge-1920.webp 1920w" sizes="100vw">
    <img class="hero__photo" src="/assets/photos/beytepe-ridge-1920.jpg" srcset="/assets/photos/beytepe-ridge-960.jpg 960w, /assets/photos/beytepe-ridge-1920.jpg 1920w" sizes="100vw" alt="" width="1920" height="1440" fetchpriority="high" loading="eager" decoding="async">
  </picture>
  <div class="hero__shade" aria-hidden="true"></div>
  <svg class="topo" id="topo" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"></svg>

  <div class="wrap hero__in">
    <p class="eyebrow rise">2nd International Conference</p>
    <h1 id="main-content" tabindex="-1" class="rise">Green Chemistry <em>&amp;</em> Sustainable Technologies</h1>
    <p class="hero__meta rise">${escapeHtml(metaLine)}</p>

    <div class="cta rise">
      <button type="button" class="btn btn--red" data-open-abstract>Submit Abstract <span aria-hidden="true">→</span></button>
      <button type="button" class="btn btn--line" id="heroAuthBtn" data-open-auth="register">Sign In / Register</button>
    </div>
  </div>
</section>`;
}

export function initHeroContours() {
  renderContours(document.getElementById('topo'), {
    rings: 7,
    cx: 980,
    cy: 440,
    baseR: 220,
    stepR: 115,
    squeeze: 0.64,
    seedStep: 0.35,
    stroke: '#A3DBAB',
    baseOpacity: 0.22,
    stepOpacity: 0.022,
  });
}
