const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Renders subtle Beytepe topographic contour paths into an inline SVG container.
 */
export function renderContours(svg, options = {}) {
  if (!svg) return;

  const {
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
  } = options;

  svg.textContent = '';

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

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', `M${pts.join('L')}Z`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', stroke);
    path.setAttribute('stroke-width', String(strokeWidth));
    path.setAttribute('stroke-opacity', Math.max(0.03, baseOpacity - i * stepOpacity).toFixed(3));
    svg.appendChild(path);
  }
}
