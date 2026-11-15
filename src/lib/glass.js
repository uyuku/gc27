const GLASS_SELECTOR = '.btn, .dates li, .notice-col, .portal-card, .tlist, .site__in';
const THEME_STORAGE_KEY = 'gc27_theme';
const VALID_THEMES = new Set(['light', 'dark', 'dim']);

export function initLiquidGlassPointer() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  let activeEl = null;
  let pendingEvent = null;
  let rafId = 0;

  function applyPointer(e) {
    rafId = 0;
    const target = e.target?.closest?.(GLASS_SELECTOR) || null;

    if (activeEl && activeEl !== target) {
      activeEl.style.removeProperty('--mx');
      activeEl.style.removeProperty('--my');
      activeEl.style.removeProperty('--angle-1');
      activeEl = null;
    }

    if (!target) return;
    activeEl = target;

    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const py = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    const nx = (px - 50) / 50;

    target.style.setProperty('--mx', `${px.toFixed(1)}%`);
    target.style.setProperty('--my', `${py.toFixed(1)}%`);
    target.style.setProperty('--angle-1', `${(-75 + nx * 42).toFixed(1)}deg`);
  }

  document.addEventListener(
    'pointermove',
    (e) => {
      pendingEvent = e;
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          if (pendingEvent) applyPointer(pendingEvent);
        });
      }
    },
    { passive: true },
  );

  document.addEventListener(
    'pointerleave',
    () => {
      if (activeEl) {
        activeEl.style.removeProperty('--mx');
        activeEl.style.removeProperty('--my');
        activeEl.style.removeProperty('--angle-1');
        activeEl = null;
      }
    },
    true,
  );
}

export function initThemeSwitcher() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const switcher = document.getElementById('themeSwitcher');
  if (!switcher) return;

  const radios = [...switcher.querySelectorAll('input[type="radio"]')];
  let savedTheme = null;
  try {
    const raw = window.localStorage?.getItem(THEME_STORAGE_KEY);
    if (raw && VALID_THEMES.has(raw)) savedTheme = raw;
  } catch {}

  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const initialTheme = savedTheme || (systemDark ? 'dark' : 'light');

  if (savedTheme) {
    document.documentElement.dataset.theme = savedTheme;
  }

  let previousValue = null;
  for (const r of radios) {
    if (r.value === initialTheme) {
      r.checked = true;
      previousValue = r.getAttribute('c-option');
    } else {
      r.checked = false;
    }
  }
  if (previousValue) {
    switcher.setAttribute('c-previous', previousValue);
  }

  switcher.addEventListener('change', (e) => {
    const input = e.target;
    if (!input || input.type !== 'radio' || !input.checked) return;

    if (previousValue) {
      switcher.setAttribute('c-previous', previousValue);
    }
    previousValue = input.getAttribute('c-option');

    const theme = VALID_THEMES.has(input.value) ? input.value : 'light';
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage?.setItem(THEME_STORAGE_KEY, theme);
    } catch {}
  });
}
