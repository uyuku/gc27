let opener = null;

function visible(node) {
  return Boolean(node?.isConnected && node.getClientRects().length);
}

/**
 * Opens a modal <dialog>. The browser traps focus and handles Esc; this adds what it
 * does not: focus goes back to the button that started the task, even after moving
 * from one dialog to another or when that button sits in the closed mobile menu.
 */
export function openDialog(dialog) {
  if (dialog.open) return;
  const from = document.activeElement;
  if (!from?.closest('dialog')) opener = from;
  dialog.showModal();
}

export function setupDialog(dialog) {
  dialog.addEventListener('close', () => {
    if (document.querySelector('dialog[open]')) return;
    // Opened by a link such as /#account, there is no button to return to.
    const candidates = [opener !== document.body && opener, document.getElementById('menuBtn'), document.querySelector('.nav__actions button')];
    candidates.find((node) => node && visible(node))?.focus();
  });
  for (const button of dialog.querySelectorAll('[data-close-dialog]')) {
    button.addEventListener('click', () => dialog.close());
  }
}
