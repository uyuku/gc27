import { contactSentence } from './Footer.js';

/** One dialog for both Google Forms. formsController adds the form when it is opened. */
export function FormDialog() {
  return `
<dialog class="dlg dlg--form" id="form-dialog" aria-labelledby="form-dlg-title">
  <div class="dlg__head">
    <div>
      <p class="dlg__kicker" id="form-dlg-kicker"></p>
      <h2 id="form-dlg-title"></h2>
    </div>
    <button type="button" class="dlg__close" data-close-dialog aria-label="Close form">×</button>
  </div>
  <div class="form-frame" id="form-frame" hidden>
    <p class="form-frame__wait" id="form-wait">Loading the form from Google Forms. If it does not appear, open it in a new tab with the button below.</p>
  </div>
  <div class="dlg__body" id="form-notice" hidden>
    <p class="form-notice__text" id="form-notice-text"></p>
    <p class="form-notice__contact">${contactSentence()}</p>
  </div>
  <div class="dlg__foot">
    <button type="button" class="btn btn--ink btn--sm" data-close-dialog>Close</button>
    <a class="btn btn--red btn--sm" id="form-open-tab" href="#top" target="_blank" rel="noopener" hidden>Open in Google Forms</a>
  </div>
</dialog>`;
}
