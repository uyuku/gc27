import { CONFERENCE_META } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

const photo = (file) => `${import.meta.env.BASE_URL}assets/photos/${file}`;

// Two real molecules made from biomass (track 03): vanillin, from lignin, and
// 5-(hydroxymethyl)furfural, from sugars.
const VANILLIN = `
  <svg class="hero__motif hero__motif--left" viewBox="4 6 130 166" aria-hidden="true">
    <path d="M46 68L72 83L72 113L46 128L20 113L20 83ZM47.8 74.8L65.2 84.8M65.2 111.2L47.8 121.2M25 108L25 88M46 68L46 38M46 38L64.2 27.5M50 40.9L66.4 31.4M72 113L90.2 123.5M46 128L46 148"/>
    <text x="72" y="27" text-anchor="middle">O</text>
    <text x="92" y="132.5">OCH<tspan dy="3" font-size="8.5">3</tspan></text>
    <text x="41.5" y="162">OH</text>
  </svg>`;
const HMF = `
  <svg class="hero__motif hero__motif--right" viewBox="14 16 184 72" aria-hidden="true">
    <path d="M117.3 39.3L134.7 52M134.7 52L125.3 81M125.3 81L94.7 81M94.7 81L85.3 52M85.3 52L102.7 39.3M128.4 55.2L122.1 74.7M97.9 74.7L91.6 55.2M134.7 52L163.8 42.5M163.8 42.5L179.8 57M168.3 40.5L182.8 53.6M85.3 52L56.2 42.5M56.2 42.5L40.9 56.3"/>
    <text x="110" y="38" text-anchor="middle">O</text>
    <text x="187" y="68" text-anchor="middle">O</text>
    <text x="38.5" y="68" text-anchor="end">HO</text>
  </svg>`;

/** `actions` is trusted markup from the edition file. */
export function Hero({ actions }) {
  const { edition, title, datesLabel, host, campus } = CONFERENCE_META;
  return `
<section class="hero" aria-labelledby="main-content">
  <picture class="hero__media" aria-hidden="true">
    <source type="image/webp" srcset="${photo('beytepe-ridge-960.webp')} 960w, ${photo('beytepe-ridge-1920.webp')} 1920w" sizes="100vw">
    <img class="hero__photo" src="${photo('beytepe-ridge-1920.jpg')}" srcset="${photo('beytepe-ridge-960.jpg')} 960w, ${photo('beytepe-ridge-1920.jpg')} 1920w" sizes="100vw" alt="" width="1920" height="1440" fetchpriority="high" decoding="async">
  </picture>
  <div class="hero__shade" aria-hidden="true"></div>
  ${VANILLIN}
  ${HMF}
  <div class="wrap hero__banner">
    <p class="eyebrow">${escapeHtml(edition)}</p>
    <h1 id="main-content" tabindex="-1">${escapeHtml(title)}</h1>
    <p class="hero__meta"><span>${escapeHtml(datesLabel)}</span> <span>${escapeHtml(`${host}, ${campus}`)}</span></p>
    <div class="cta">${actions}
    </div>
  </div>
</section>`;
}
