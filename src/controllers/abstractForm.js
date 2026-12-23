import { PRESENTATION_FORMATS } from '../data/conference.js';
import { ABSTRACT_RULES, UPLOAD_RULES, countWords } from '../data/rules.js';
import { openDialog, setupDialog } from '../lib/dialogs.js';
import { el, h } from '../lib/dom.js';

const { minWords, maxWords, titleMin } = ABSTRACT_RULES;
const MAX_MB = UPLOAD_RULES.maxBytes / 1024 / 1024;

/** The abstract dialog: a new abstract, or an existing draft or submission being edited. */
export function createAbstractForm({ api, onPortal, onSubmitted }) {
  const dialog = el('abstract-dialog');
  const form = el('abstractForm');
  const body = el('abs-body');
  const fileInput = el('abs-file');
  const status = el('abstractStatus');
  let record = null; // the saved abstract being edited, or null for a new one
  setupDialog(dialog);

  function say(message, isError = false) {
    status.textContent = message;
    status.classList.toggle('form-status--err', isError);
  }

  function updateWords() {
    const words = countWords(body.value);
    el('abs-word-count').textContent = `${words} / ${maxWords} words`;
    el('abs-word-count').classList.toggle('is-over', words > maxWords);
    const wrong = words > 0 && (words < minWords || words > maxWords);
    body.setCustomValidity(wrong ? `Write between ${minWords} and ${maxWords} words.` : '');
  }

  function updateFile() {
    const file = record?.file;
    el('abs-file-current').hidden = !file;
    el('abs-file-current').replaceChildren(...(file ? [
      h('a', { href: `/api/abstracts/${record.id}/file` }, file.name),
      h('button', { type: 'button', className: 'text-btn', onclick: removeFile }, 'Remove file'),
    ] : []));
  }

  function showMode() {
    const submitted = record?.status === 'submitted';
    el('abstract-dlg-title').textContent = record ? `Edit ${record.referenceCode}` : 'Submit Abstract';
    el('saveDraftBtn').hidden = submitted;
    el('submitAbstractBtn').textContent = submitted ? 'Save Changes' : 'Submit Abstract';
    updateFile();
    updateWords();
  }

  function fill(item, user) {
    record = item;
    form.reset();
    if (item) el('abs-track').value = item.track;
    const format = item?.presentationFormat ?? PRESENTATION_FORMATS[0];
    for (const radio of form.elements.presentationFormat) radio.checked = radio.value === format;
    el('abs-title').value = item?.title ?? '';
    el('abs-authors').value = item?.authors ?? user?.fullName ?? '';
    el('abs-affil').value = item?.affiliation ?? user?.affiliation ?? '';
    el('abs-keywords').value = item?.keywords ?? '';
    body.value = item?.body ?? '';
    say('');
    showMode();
  }

  function chosenFileProblem() {
    const file = fileInput.files[0];
    if (!file) return '';
    if (!UPLOAD_RULES.extensions.some((ext) => file.name.toLowerCase().endsWith(ext))) return 'Attach a PDF or Word .docx file.';
    return file.size > UPLOAD_RULES.maxBytes ? `The file is larger than ${MAX_MB} MB.` : '';
  }
  fileInput.addEventListener('change', () => say(chosenFileProblem(), true));
  body.addEventListener('input', updateWords);

  async function removeFile() {
    try {
      const { portal } = await api.removeFile(record.id);
      onPortal(portal);
      record = portal.abstracts.find((item) => item.id === record.id);
      updateFile();
      fileInput.focus();
      say('File removed.');
    } catch (err) {
      say(err.message, true);
    }
  }

  // "Save Draft" skips the browser's validation, so an unfinished abstract can be kept.
  el('saveDraftBtn').formNoValidate = true;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const target = event.submitter?.value === 'draft' ? 'draft' : 'submitted';
    if (el('abs-title').value.trim().length < titleMin) {
      say(`Enter a title of at least ${titleMin} characters.`, true);
      el('abs-title').focus();
      return;
    }
    const problem = chosenFileProblem();
    if (problem) {
      say(problem, true);
      return;
    }
    const buttons = [el('saveDraftBtn'), el('submitAbstractBtn')];
    buttons.forEach((button) => { button.disabled = true; });
    say('Saving...');
    const wasSubmitted = record?.status === 'submitted';
    try {
      const saved = await api.saveAbstract(record?.id, {
        status: target,
        track: el('abs-track').value,
        presentationFormat: form.elements.presentationFormat.value,
        title: el('abs-title').value,
        authors: el('abs-authors').value,
        affiliation: el('abs-affil').value,
        keywords: el('abs-keywords').value,
        body: body.value,
      });
      let { portal } = saved;
      let fileError = '';
      if (fileInput.files[0]) {
        try {
          ({ portal } = await api.uploadFile(saved.id, fileInput.files[0]));
          fileInput.value = '';
        } catch (err) {
          fileError = err.message;
        }
      }
      onPortal(portal);
      record = portal.abstracts.find((item) => item.id === saved.id);
      showMode();
      if (fileError) say(`Saved as ${saved.referenceCode}, but the file was not attached: ${fileError}`, true);
      else if (target === 'draft') say(`Draft ${saved.referenceCode} saved. It is not submitted yet.`);
      else {
        dialog.close();
        onSubmitted(wasSubmitted ? `Changes to ${saved.referenceCode} are saved.` : `Your abstract is submitted. Its reference is ${saved.referenceCode}.`);
      }
    } catch (err) {
      say(err.message, true);
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  });

  return {
    /** Unsaved text in a new abstract survives closing and reopening the window. */
    open({ item = null, track = '', user }) {
      const unsavedNew = !record && !item && (el('abs-title').value || body.value);
      if (!unsavedNew) fill(item, user);
      if (track) el('abs-track').value = track;
      openDialog(dialog);
      (item || track ? el('abs-title') : el('abs-track')).focus();
    },
    clear: () => fill(null, null),
  };
}
