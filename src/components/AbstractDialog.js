import { CONFERENCE_META, FOCUS_TRACKS, PRESENTATION_FORMATS } from '../data/conference.js';
import { ABSTRACT_RULES, UPLOAD_RULES } from '../data/rules.js';
import { escapeHtml } from '../lib/dom.js';

const R = ABSTRACT_RULES;

export function AbstractDialog() {
  const trackOptions = FOCUS_TRACKS.map(
    (track) => `<option value="${escapeHtml(track.value)}">${escapeHtml(track.value)}</option>`,
  ).join('');
  const formatRadios = PRESENTATION_FORMATS.map(
    (format) => `
      <label class="radio-opt"><input type="radio" name="presentationFormat" value="${escapeHtml(format)}"><span>${escapeHtml(format)}</span></label>`,
  ).join('');

  return `
<dialog class="dlg" id="abstract-dialog" aria-labelledby="abstract-dlg-title">
  <div class="dlg__head">
    <div>
      <p class="dlg__kicker" id="abstract-dlg-kicker">Deadline: ${escapeHtml(CONFERENCE_META.abstractDeadlineLabel)}</p>
      <h2 id="abstract-dlg-title">Submit Abstract</h2>
    </div>
    <button type="button" class="dlg__close" data-close-dialog aria-label="Close abstract form">×</button>
  </div>
  <form class="dlg__body" id="abstractForm" novalidate>
    <div class="field">
      <label for="abs-track">Focus track</label>
      <select id="abs-track">${trackOptions}</select>
    </div>

    <fieldset class="radio-group radio-group--row">
      <legend>Presentation format</legend>${formatRadios}
    </fieldset>

    <div class="field">
      <label for="abs-title">Abstract title</label>
      <input type="text" id="abs-title" minlength="${R.titleMin}" maxlength="${R.titleMax}" required data-error="abs-title-err">
      <div class="error-msg" id="abs-title-err">Enter a title of at least ${R.titleMin} characters.</div>
    </div>

    <div class="field-grid">
      <div class="field">
        <label for="abs-authors">Authors</label>
        <input type="text" id="abs-authors" minlength="2" maxlength="${R.authorsMax}" required data-error="abs-authors-err">
        <div class="error-msg" id="abs-authors-err">List the authors.</div>
      </div>
      <div class="field">
        <label for="abs-affil">Affiliations</label>
        <input type="text" id="abs-affil" minlength="2" maxlength="${R.affiliationMax}" required data-error="abs-affil-err">
        <div class="error-msg" id="abs-affil-err">Enter the authors' affiliations.</div>
      </div>
    </div>

    <div class="field">
      <label for="abs-keywords">Keywords (optional)</label>
      <span class="hint" id="abs-keywords-hint">Separate them with commas.</span>
      <input type="text" id="abs-keywords" maxlength="${R.keywordsMax}" aria-describedby="abs-keywords-hint">
    </div>

    <div class="field">
      <label for="abs-body">Abstract text</label>
      <span class="hint" id="abs-body-hint">In English, between ${R.minWords} and ${R.maxWords} words.</span>
      <textarea id="abs-body" rows="9" maxlength="${R.maxChars}" required aria-describedby="abs-body-hint" data-error="abs-body-err"></textarea>
      <div class="word-row">
        <span class="error-msg" id="abs-body-err">Write between ${R.minWords} and ${R.maxWords} words.</span>
        <span class="word-count" id="abs-word-count">0 / ${R.maxWords} words</span>
      </div>
    </div>

    <div class="field">
      <label for="abs-file">Attach a file (optional)</label>
      <span class="hint" id="abs-file-hint">One PDF or Word .docx file, up to ${UPLOAD_RULES.maxBytes / 1024 / 1024} MB.</span>
      <div class="file-current" id="abs-file-current" hidden></div>
      <input type="file" id="abs-file" accept="${UPLOAD_RULES.extensions.join(',')}" aria-describedby="abs-file-hint">
    </div>
  </form>
  <div class="dlg__foot">
    <p class="form-status" id="abstractStatus" role="status"></p>
    <button type="submit" form="abstractForm" class="btn btn--ink btn--sm" value="draft" id="saveDraftBtn">Save Draft</button>
    <button type="submit" form="abstractForm" class="btn btn--red btn--sm" value="submitted" id="submitAbstractBtn">Submit Abstract</button>
  </div>
</dialog>`;
}
