export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function el(id) {
  return document.getElementById(id);
}

const READ_ONLY = new Set(['form', 'list']); // these exist as properties but can only be set as attributes

/**
 * Builds an element. Strings always become text nodes, never markup, so data typed
 * by participants is safe here. Falsy children are skipped.
 */
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && !READ_ONLY.has(key)) node[key] = value;
    else node.setAttribute(key, value);
  }
  for (const child of children.flat()) if (child || child === 0) node.append(child);
  return node;
}
