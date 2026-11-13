const FIELD_SELECTOR = 'input:not([type="radio"]), select, textarea';

export function initPostInteractionValidation() {
  const announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.className = 'visually-hidden';
  document.body.appendChild(announcer);

  const dirty = new WeakMap();
  const flagged = new WeakSet();
  const announced = new WeakSet();
  let announceTimer;

  const supportsUserInvalid =
    typeof CSS !== 'undefined' &&
    CSS.supports &&
    CSS.supports('selector(:user-invalid)');

  function linkError(field, shown) {
    const errorId = field.dataset?.error || '';
    if (!errorId) return;
    const ids = (field.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) field.setAttribute('aria-describedby', ids.join(' '));
    else field.removeAttribute('aria-describedby');
  }

  function announceError(field) {
    const errorId = field.dataset?.error || '';
    const errEl = errorId ? document.getElementById(errorId) : null;
    if (!errEl) return;
    const label = field.labels?.[0] ? `${field.labels[0].textContent.trim()}: ` : '';
    clearTimeout(announceTimer);
    announcer.textContent = '';
    announceTimer = setTimeout(() => {
      announcer.textContent = label + errEl.textContent.trim();
    }, 350);
  }

  function syncField(field, shouldAnnounce) {
    if (!field?.matches?.(FIELD_SELECTOR)) return;

    const isInvalid = supportsUserInvalid
      ? field.matches(':user-invalid')
      : !field.validity.valid && dirty.get(field)?.blurred === true;

    if (!supportsUserInvalid) {
      const state = dirty.get(field);
      if (state?.blurred) {
        field.classList.toggle('user-invalid-fallback', !field.validity.valid);
        field.classList.toggle('user-valid-fallback', field.validity.valid);
      }
    }

    if (isInvalid) {
      if (shouldAnnounce && !announced.has(field)) {
        announceError(field);
        announced.add(field);
      }
      field.setAttribute('aria-invalid', 'true');
      linkError(field, true);
      flagged.add(field);
    } else if (flagged.has(field) || field.getAttribute('aria-invalid') !== 'true') {
      field.setAttribute('aria-invalid', 'false');
      linkError(field, false);
      flagged.delete(field);
      announced.delete(field);
    }
  }

  document.querySelectorAll(FIELD_SELECTOR).forEach((el) => {
    el.setAttribute('aria-invalid', 'false');
  });

  document.addEventListener(
    'blur',
    (e) => {
      const t = e.target;
      if (!t.matches?.(FIELD_SELECTOR)) return;
      const state = dirty.get(t) || { edited: false, blurred: false };
      state.blurred = true;
      dirty.set(t, state);
      syncField(t, true);
    },
    true,
  );

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.matches?.(FIELD_SELECTOR)) return;
    const state = dirty.get(t) || { edited: false, blurred: false };
    state.edited = true;
    dirty.set(t, state);
    t.setCustomValidity?.('');
    syncField(t, false);
  });

  document.addEventListener(
    'invalid',
    (e) => {
      const t = e.target;
      dirty.set(t, { edited: true, blurred: true });
      announced.add(t);
      syncField(t, false);
    },
    true,
  );
}
