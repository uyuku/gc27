import { CONFERENCE_META, FOCUS_TRACKS, PRESENTATION_FORMATS } from '../data/conference.js';
import { escapeHtml } from '../lib/dom.js';

export function AbstractDialog() {
  const trackOptions = FOCUS_TRACKS.map(
    (track) => `<option value="${escapeHtml(track.value)}">${escapeHtml(track.value)}</option>`,
  ).join('\n        ');

  const formatRadios = PRESENTATION_FORMATS.map(
    (fmt, idx) => `
      <label class="radio-opt"><input type="radio" name="presentationFormat" value="${escapeHtml(fmt)}"${idx === 0 ? ' checked' : ''}><span>${escapeHtml(fmt)}</span></label>`,
  ).join('');

  return `
<dialog class="dlg" id="abstract-dialog" closedby="any" aria-labelledby="abstract-dlg-title">
  <div class="dlg__head">
    <div>
      <p class="dlg__kicker">Call for Papers · Deadline ${escapeHtml(CONFERENCE_META.abstractDeadlineLabel)}</p>
      <h2 id="abstract-dlg-title">Submit Abstract</h2>
    </div>
    <form method="dialog">
      <button type="submit" value="close" class="dlg__close" aria-label="Close abstract submission">×</button>
    </form>
  </div>
  <form class="dlg__body" id="abstractForm" action="/api/abstracts" method="post">
    <div class="field">
      <label for="abs-track">Focus Track</label>
      <select id="abs-track" name="track" autofocus>
        ${trackOptions}
      </select>
    </div>

    <fieldset class="radio-group">
      <legend>Presentation format</legend>${formatRadios}
    </fieldset>

    <div class="field">
      <label for="abs-title">Abstract title</label>
      <input type="text" id="abs-title" name="title" minlength="5" maxlength="240" required data-error="abs-title-err">
      <div class="error-msg" id="abs-title-err">Enter an abstract title (at least 5 characters).</div>
    </div>

    <div class="field-grid">
      <div class="field">
        <label for="abs-authors">Author(s)</label>
        <input type="text" id="abs-authors" name="authors" minlength="2" maxlength="300" required data-error="abs-authors-err">
        <div class="error-msg" id="abs-authors-err">List the contributing author(s).</div>
      </div>
      <div class="field">
        <label for="abs-affil">Affiliation</label>
        <input type="text" id="abs-affil" name="affiliation" autocomplete="organization" minlength="2" maxlength="240" required data-error="abs-affil-err">
        <div class="error-msg" id="abs-affil-err">Enter the primary affiliation.</div>
      </div>
    </div>

    <div class="field">
      <label for="abs-keywords">Keywords</label>
      <input type="text" id="abs-keywords" name="keywords" maxlength="200" placeholder="Comma-separated keywords">
    </div>

    <div class="field">
      <label for="abs-body">Abstract text</label>
      <span class="hint" id="abs-body-hint">English text, between 10 and 300 words.</span>
      <textarea id="abs-body" name="body" required aria-describedby="abs-body-hint" data-error="abs-body-err"></textarea>
      <div class="word-row">
        <span class="error-msg" id="abs-body-err">Write between 10 and 300 words.</span>
        <span class="word-count" id="abs-word-count">0 / 300 words</span>
      </div>
    </div>

    <p class="form-status" id="abstractStatus" role="status"></p>
  </form>
  <div class="dlg__foot">
    <form method="dialog"><button type="submit" value="cancel" class="btn btn--ink btn--sm">Cancel</button></form>
    <button type="submit" form="abstractForm" class="btn btn--red btn--sm" id="submitAbstractBtn">Submit Abstract</button>
  </div>
</dialog>`;
}
