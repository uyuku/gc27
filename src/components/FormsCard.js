import { ALL_REGISTRATION_CATEGORIES } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

/** Registration card of the Google Forms edition. formsController fills in the state. */
export function FormsCard() {
  const options = ALL_REGISTRATION_CATEGORIES.map((category, index) => `
          <label class="radio-opt"><input type="radio" name="formCategory" value="${escapeHtml(category)}"${index === 1 ? ' checked' : ''}><span>${escapeHtml(category)}</span></label>`).join('');
  return `
    <div class="portal-card">
      <div class="portal-card__head">
        <h3>Registration form</h3>
        <span class="portal-badge" id="regFormBadge"></span>
      </div>
      <div id="regFormOpen" hidden>
        <fieldset class="radio-group">
          <legend>Your category</legend>${options}
        </fieldset>
        <div class="portal-card__actions">
          <button type="button" class="btn btn--red" data-open-form="registration" data-use-category>Open registration form</button>
          <a class="btn btn--ink" id="regFormLink" href="#registration" target="_blank" rel="noopener">Open in Google Forms</a>
        </div>
      </div>
      <p id="regFormNotice" hidden></p>
    </div>`;
}
