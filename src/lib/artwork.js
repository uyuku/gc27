const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

function addContourRings(parent, {
  rings = 7,
  cx = 980,
  cy = 440,
  baseR = 220,
  stepR = 115,
  squeeze = 0.64,
  seedStep = 0.35,
  stroke = '#A3DBAB',
  baseOpacity = 0.22,
  stepOpacity = 0.022,
  strokeWidth = 1,
  steps = 120,
  wobble1 = 0.12,
  wobble2 = 0.05,
}) {
  for (let i = 0; i < rings; i += 1) {
    const r = baseR + i * stepR;
    const seed = i * seedStep;
    const pts = [];
    for (let s = 0; s <= steps; s += 1) {
      const a = (s / steps) * Math.PI * 2;
      const w = Math.sin(a * 3 + seed) * wobble1 + Math.cos(a * 5 - seed * 0.7) * wobble2;
      const rr = r * (1 + w);
      pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr * squeeze).toFixed(1)}`);
    }
    parent.appendChild(svgEl('path', {
      d: `M${pts.join('L')}Z`,
      fill: 'none',
      stroke,
      'stroke-width': strokeWidth,
      'stroke-opacity': Math.max(0.03, baseOpacity - i * stepOpacity).toFixed(3),
    }));
  }
}

function addHexLattice(parent, {
  cx,
  cy,
  radius = 68,
  cols = 3,
  rows = 2,
  stroke = '#A3DBAB',
  opacity = 0.18,
  rotate = 0,
}) {
  const g = svgEl('g', {
    transform: rotate ? `rotate(${rotate} ${cx} ${cy})` : '',
    fill: 'none',
    stroke,
    'stroke-width': '1',
    'stroke-opacity': opacity,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  if (!rotate) g.removeAttribute('transform');

  const dx = Math.sqrt(3) * radius;
  const dy = 1.5 * radius;
  const startX = cx - ((cols - 1) * dx) / 2;
  const startY = cy - ((rows - 1) * dy) / 2;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const hx = startX + c * dx + (r % 2 ? dx / 2 : 0);
      const hy = startY + r * dy;
      const pts = [];
      for (let k = 0; k < 6; k += 1) {
        const ang = (Math.PI / 3) * k - Math.PI / 6;
        pts.push(`${(hx + Math.cos(ang) * radius).toFixed(1)},${(hy + Math.sin(ang) * radius).toFixed(1)}`);
      }
      g.appendChild(svgEl('polygon', { points: pts.join(' ') }));
      if ((r + c) % 2 === 0) {
        g.appendChild(svgEl('circle', { cx: hx.toFixed(1), cy: hy.toFixed(1), r: (radius * 0.52).toFixed(1), 'stroke-dasharray': '4 5' }));
      }
    }
  }
  parent.appendChild(g);
}

function addHarmonicOrbitals(parent, { cx, cy, rx = 180, ry = 62, stroke = '#A3DBAB', opacity = 0.16, angles = [0, 60, 120] }) {
  const g = svgEl('g', {
    fill: 'none',
    stroke,
    'stroke-width': '1',
    'stroke-opacity': opacity,
  });
  for (const angle of angles) {
    g.appendChild(svgEl('ellipse', {
      cx,
      cy,
      rx,
      ry,
      transform: `rotate(${angle} ${cx} ${cy})`,
    }));
  }
  g.appendChild(svgEl('circle', { cx, cy, r: 5, fill: stroke, 'fill-opacity': Math.min(0.4, opacity * 1.8), stroke: 'none' }));
  parent.appendChild(g);
}

/**
 * Hero artwork: Beytepe organic elevation contours + fine harmonic molecular geometry
 * weaving across the upper-right forest canvas.
 */
export function initHeroArtwork() {
  const svg = document.getElementById('topo');
  if (!svg) return;
  svg.textContent = '';

  addContourRings(svg, {
    rings: 7,
    cx: 980,
    cy: 430,
    baseR: 210,
    stepR: 112,
    squeeze: 0.64,
    stroke: '#A3DBAB',
    baseOpacity: 0.22,
    stepOpacity: 0.022,
  });

  addHexLattice(svg, {
    cx: 1030,
    cy: 260,
    radius: 54,
    cols: 3,
    rows: 2,
    stroke: '#A3DBAB',
    opacity: 0.24,
    rotate: -12,
  });

  addHarmonicOrbitals(svg, {
    cx: 1030,
    cy: 260,
    rx: 155,
    ry: 52,
    stroke: '#A3DBAB',
    opacity: 0.18,
    angles: [-18, 42, 102],
  });
}

/**
 * Dates section backdrop: luminous botanical/crystallographic vector geometry subtly
 * refracted behind the Liquid Glass date cards.
 */
export function initDatesArtwork() {
  const svg = document.getElementById('datesArt');
  if (!svg) return;
  svg.textContent = '';

  addHexLattice(svg, {
    cx: 1220,
    cy: 210,
    radius: 64,
    cols: 4,
    rows: 2,
    stroke: 'currentColor',
    opacity: 0.28,
    rotate: 8,
  });

  addContourRings(svg, {
    rings: 5,
    cx: 240,
    cy: 330,
    baseR: 180,
    stepR: 108,
    squeeze: 0.58,
    stroke: 'currentColor',
    baseOpacity: 0.26,
    stepOpacity: 0.03,
    strokeWidth: 1.25,
    wobble1: 0.09,
    wobble2: 0.04,
  });
}

/**
 * Tracks section backdrop: crystalline hexagonal trace + orbital contours glowing softly
 * behind clear Liquid Glass track pills.
 */
export function initTracksArtwork() {
  const svg = document.getElementById('tracksContours');
  if (!svg) return;
  svg.textContent = '';

  addContourRings(svg, {
    rings: 6,
    cx: 210,
    cy: 430,
    baseR: 240,
    stepR: 125,
    squeeze: 0.62,
    stroke: 'currentColor',
    baseOpacity: 0.26,
    stepOpacity: 0.025,
    strokeWidth: 1.25,
    wobble1: 0.09,
    wobble2: 0.04,
  });

  addHexLattice(svg, {
    cx: 1120,
    cy: 430,
    radius: 72,
    cols: 3,
    rows: 3,
    stroke: 'currentColor',
    opacity: 0.28,
    rotate: 16,
  });

  addHarmonicOrbitals(svg, {
    cx: 190,
    cy: 430,
    rx: 170,
    ry: 56,
    stroke: 'currentColor',
    opacity: 0.25,
    angles: [-12, 48, 108],
  });
}

/**
 * Speakers section backdrop: subtle molecular orbital arcs and contour waves behind
 * keynote announcement glass panes.
 */
export function initSpeakersArtwork() {
  const svg = document.getElementById('speakersArt');
  if (!svg) return;
  svg.textContent = '';

  addContourRings(svg, {
    rings: 5,
    cx: 1180,
    cy: 260,
    baseR: 190,
    stepR: 112,
    squeeze: 0.60,
    stroke: 'currentColor',
    baseOpacity: 0.24,
    stepOpacity: 0.028,
    strokeWidth: 1.2,
    wobble1: 0.08,
    wobble2: 0.035,
  });

  addHarmonicOrbitals(svg, {
    cx: 310,
    cy: 290,
    rx: 165,
    ry: 58,
    stroke: 'currentColor',
    opacity: 0.24,
    angles: [14, 74, 134],
  });
}

/**
 * Registration section backdrop: layered pine contour rings + delicate polymer bond trace
 * behind the frosted Conference Portal Liquid Glass card.
 */
export function initRegArtwork() {
  const svg = document.getElementById('regContours');
  if (!svg) return;
  svg.textContent = '';

  addContourRings(svg, {
    rings: 6,
    cx: 1220,
    cy: 340,
    baseR: 210,
    stepR: 116,
    squeeze: 0.62,
    stroke: 'currentColor',
    baseOpacity: 0.28,
    stepOpacity: 0.028,
    strokeWidth: 1.25,
    wobble1: 0.08,
    wobble2: 0.035,
  });

  addHexLattice(svg, {
    cx: 1050,
    cy: 290,
    radius: 62,
    cols: 3,
    rows: 2,
    stroke: 'currentColor',
    opacity: 0.26,
    rotate: -14,
  });
}
