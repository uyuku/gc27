const GLASS_SELECTOR = '.btn, .dates li, .notice-col, .portal-card, .tlist, .site__in';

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
