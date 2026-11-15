import { CONFERENCE_META } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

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
  const svg = document.getElementById('topo');
  if (!svg) return;
  const ns = 'http://www.w3.org/2000/svg';

  function ring(cx, cy, r, seed, squeeze) {
    const pts = [];
    const steps = 120;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const w = Math.sin(a * 3 + seed) * 0.12 + Math.cos(a * 5 - seed * 0.7) * 0.05;
      const rr = r * (1 + w);
      pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr * squeeze).toFixed(1)}`);
    }
    return `M${pts.join('L')}Z`;
  }

  for (let i = 0; i < 7; i++) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', ring(980, 440, 220 + i * 115, i * 0.35, 0.64));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#A3DBAB');
    path.setAttribute('stroke-width', '1');
    path.setAttribute('stroke-opacity', (0.22 - i * 0.022).toFixed(3));
    svg.appendChild(path);
  }
}
