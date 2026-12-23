import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/header.css';
import '../styles/dialogs.css';
import '../styles/account.css';
import '../styles/admin.css';

import { ALL_REGISTRATION_CATEGORIES, CONFERENCE_META, FOCUS_TRACKS, PRESENTATION_FORMATS } from '../data/conference.js';
import { ABSTRACT_STATUSES, REGISTRATION_STATUSES, REVIEW_STATUSES } from '../data/rules.js';
import { ApiClient } from '../lib/api.js';
import { openDialog, setupDialog } from '../lib/dialogs.js';
import { el, h } from '../lib/dom.js';
import { loadFonts } from '../lib/fonts.js';

const api = new ApiClient();
const nowrap = (text) => h('span', { className: 'nowrap' }, text);
const date = (value) => nowrap(value ? value.slice(0, 10) : '');
const statusTag = (status, labels) => h('span', { className: 'status-tag', 'data-status': status }, labels[status] ?? status);

const SUBMITTED_STATUSES = Object.fromEntries(Object.entries(ABSTRACT_STATUSES).filter(([key]) => key !== 'draft'));

/** Everything that differs between the two lists. */
const VIEWS = {
  registrations: {
    title: 'Registrations',
    search: 'Name, email, affiliation, reference or notes',
    filters: [
      ['status', 'Status', Object.entries(REGISTRATION_STATUSES)],
      ['category', 'Category', ALL_REGISTRATION_CATEGORIES.map((item) => [item, item])],
    ],
    statuses: REGISTRATION_STATUSES,
    settable: () => Object.keys(REGISTRATION_STATUSES),
    noteField: 'adminNote',
    heading: (item) => item.fullName,
    columns: [
      ['Participant', (item) => [h('strong', {}, item.fullName), h('span', { className: 'sub' }, item.email)]],
      ['Affiliation', (item) => item.affiliation],
      ['Category', (item) => item.category],
      ['Fee tier', (item) => nowrap(item.feeTierLabel)],
      ['Status', (item) => statusTag(item.status, REGISTRATION_STATUSES)],
      ['Registered', (item) => date(item.createdAt)],
    ],
    details: (item) => [
      ['Reference', item.referenceCode],
      ['Email', h('a', { href: `mailto:${item.email}` }, item.email)],
      ['Affiliation', item.affiliation],
      ['Category', item.category],
      ['Fee', `${item.feeLabel} (${item.feeTierLabel} rate)`],
      ['Dietary requirement', item.dietary || 'Not given'],
      ['Notes', item.notes || 'None'],
      ['Registered', `${item.createdAt} UTC`],
    ],
  },
  abstracts: {
    title: 'Abstracts',
    search: 'Title, author, affiliation, keyword or reference',
    filters: [
      ['status', 'Status', Object.entries(SUBMITTED_STATUSES)],
      ['track', 'Track', FOCUS_TRACKS.map((track) => [track.value, track.value])],
      ['format', 'Format', PRESENTATION_FORMATS.map((item) => [item, item])],
    ],
    statuses: ABSTRACT_STATUSES,
    settable: (item) => (item.status === 'withdrawn' ? ['withdrawn'] : REVIEW_STATUSES),
    noteField: 'reviewNote',
    heading: (item) => item.title,
    columns: [
      ['Abstract', (item) => [h('strong', {}, item.title), h('span', { className: 'sub' }, item.authors)]],
      ['Track', (item) => item.track],
      ['Format', (item) => item.presentationFormat],
      ['File', (item) => (item.file ? item.file.name.split('.').pop().toUpperCase() : 'None')],
      ['Status', (item) => statusTag(item.status, ABSTRACT_STATUSES)],
      ['Submitted', (item) => date(item.submittedAt)],
    ],
    details: (item) => [
      ['Reference', item.referenceCode],
      ['Authors', item.authors],
      ['Affiliations', item.affiliation],
      ['Track', item.track],
      ['Format', item.presentationFormat],
      ['Keywords', item.keywords || 'None'],
      ['Submitted by', [`${item.submitterName}, `, h('a', { href: `mailto:${item.submitterEmail}` }, item.submitterEmail)]],
      ['File', item.file ? h('a', { href: `/api/admin/abstracts/${item.id}/file` }, `${item.file.name} (${Math.max(1, Math.round(item.file.size / 1024))} KB)`) : 'None'],
      ['Abstract', h('div', { className: 'abstract-text' }, item.body)],
      ['Length', `${item.wordCount} words`],
    ],
  },
};

let view = 'registrations';
let page = 1;
let latest = 0; // ignore answers that arrive after a newer request

function pageShell(user, ...content) {
  el('admin').replaceChildren(
    h('header', { className: 'site' },
      h('div', { className: 'wrap site__in' },
        h('a', { className: 'brand', href: '/', 'aria-label': `${CONFERENCE_META.code} website` },
          h('span', { className: 'brand__logo', 'aria-hidden': 'true' }),
          h('span', { className: 'brand__sep', 'aria-hidden': 'true' }),
          h('span', { className: 'brand__gc', 'aria-hidden': 'true' }, CONFERENCE_META.code)),
        h('div', { className: 'admin-user' },
          user && h('span', {}, user.fullName),
          h('a', { className: 'btn btn--ink btn--sm', href: '/' }, 'Website'),
          user && h('button', { type: 'button', className: 'btn btn--ink btn--sm', onclick: signOut }, 'Sign Out')))),
    h('main', { className: 'wrap admin' }, ...content),
  );
}

async function signOut() {
  await api.logout().catch(() => {});
  start();
}

function gate(message, linkText) {
  pageShell(null,
    h('h1', {}, 'Organizer panel'),
    h('p', { className: 'admin__lead' }, message),
    h('p', {}, h('a', { className: 'btn btn--red', href: '/#account' }, linkText)));
}

function filterField([name, label, options]) {
  return h('div', { className: 'field' },
    h('label', { htmlFor: `f-${name}` }, label),
    h('select', { id: `f-${name}`, name, onchange: () => load(1) },
      h('option', { value: '' }, 'All'),
      options.map(([value, text]) => h('option', { value }, text))));
}

function query() {
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(el('filters'))) if (value.trim()) params.set(key, value.trim());
  return params;
}

function showView(name) {
  view = name;
  const config = VIEWS[name];
  for (const button of document.querySelectorAll('.admin-tabs button')) {
    if (button.dataset.view === name) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  let timer;
  el('panel').replaceChildren(
    h('form', { id: 'filters', className: 'filters', role: 'search', onsubmit: (event) => { event.preventDefault(); load(1); } },
      h('div', { className: 'field filters__search' },
        h('label', { htmlFor: 'f-q' }, 'Search'),
        h('input', {
          type: 'search', id: 'f-q', name: 'q', maxLength: 200, placeholder: config.search,
          oninput: () => { clearTimeout(timer); timer = setTimeout(() => load(1), 250); },
        })),
      config.filters.map(filterField)),
    h('div', { className: 'result-bar' },
      h('p', { id: 'result-count', role: 'status' }),
      h('div', { className: 'result-bar__export' },
        h('a', { className: 'btn btn--ink btn--sm', id: 'export-csv' }, 'Export CSV'),
        h('a', { className: 'btn btn--ink btn--sm', id: 'export-json' }, 'Export JSON'))),
    h('div', { id: 'results' }),
    h('nav', { className: 'pager', id: 'pager', 'aria-label': 'Pages' }),
  );
  load(1);
}

async function load(wantedPage = page) {
  const config = VIEWS[view];
  const params = query();
  // Exports contain exactly what the current search and filters match, on every page.
  for (const format of ['csv', 'json']) el(`export-${format}`).href = `/api/admin/export/${view}.${format}?${params}`;
  params.set('page', wantedPage);
  latest += 1;
  const request = latest;
  try {
    const result = await api.request('GET', `/api/admin/${view}?${params}`);
    if (request !== latest) return;
    page = result.page;
    el('result-count').textContent = `${result.total} ${result.total === 1 ? 'result' : 'results'}`;
    el('results').replaceChildren(result.rows.length ? table(config, result.rows) : h('p', { className: 'admin__empty' }, 'Nothing matches.'));
    el('pager').hidden = result.pages < 2;
    el('pager').replaceChildren(
      h('button', { type: 'button', className: 'btn btn--ink btn--sm', disabled: page === 1, onclick: () => load(page - 1) }, 'Previous'),
      h('span', {}, `Page ${page} of ${result.pages}`),
      h('button', { type: 'button', className: 'btn btn--ink btn--sm', disabled: page === result.pages, onclick: () => load(page + 1) }, 'Next'));
  } catch (err) {
    if (request !== latest) return;
    if (err.status === 401 || err.status === 403) { start(); return; }
    el('result-count').textContent = err.message;
  }
}

function table(config, rows) {
  return h('table', { className: 'admin-table' },
    h('thead', {}, h('tr', {}, config.columns.map(([label]) => h('th', { scope: 'col' }, label)), h('th', { scope: 'col' }, h('span', { className: 'visually-hidden' }, 'Open')))),
    h('tbody', {}, rows.map((item) => h('tr', {},
      config.columns.map(([label, cell]) => h('td', { 'data-label': label }, cell(item))),
      h('td', { className: 'admin-table__open' },
        h('button', { type: 'button', className: 'btn btn--ink btn--sm', 'aria-label': `Open ${config.heading(item)}`, onclick: () => openRecord(item) }, 'Open'))))));
}

function openRecord(item) {
  const config = VIEWS[view];
  el('record-kicker').textContent = item.referenceCode;
  el('record-title').textContent = config.heading(item);
  el('record-details').replaceChildren(...config.details(item).map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value))));
  el('record-status').replaceChildren(...config.settable(item).map((status) => h('option', { value: status, selected: status === item.status }, config.statuses[status])));
  el('record-status').disabled = config.settable(item).length < 2;
  el('record-note').value = item[config.noteField];
  el('record-message').textContent = '';
  el('record-form').onsubmit = async (event) => {
    event.preventDefault();
    el('record-save').disabled = true;
    try {
      await api.request('PATCH', `/api/admin/${view}/${item.id}`, { body: { status: el('record-status').value, note: el('record-note').value } });
      el('record-dialog').close();
      await Promise.all([load(), loadSummary()]);
    } catch (err) {
      el('record-message').textContent = err.message;
    } finally {
      el('record-save').disabled = false;
    }
  };
  openDialog(el('record-dialog'));
  el('record-dialog').querySelector('.dlg__body').scrollTop = 0;
}

function recordDialog() {
  return h('dialog', { className: 'dlg', id: 'record-dialog', 'aria-labelledby': 'record-title' },
    h('div', { className: 'dlg__head' },
      h('div', {}, h('p', { className: 'dlg__kicker', id: 'record-kicker' }), h('h2', { id: 'record-title' })),
      h('button', { type: 'button', className: 'dlg__close', 'data-close-dialog': '', 'aria-label': 'Close' }, '×')),
    h('div', { className: 'dlg__body' },
      h('dl', { className: 'record', id: 'record-details' }),
      h('form', { className: 'form-stack', id: 'record-form' },
        h('div', { className: 'field' }, h('label', { htmlFor: 'record-status' }, 'Status'), h('select', { id: 'record-status' })),
        h('div', { className: 'field' },
          h('label', { htmlFor: 'record-note' }, 'Note'),
          h('span', { className: 'hint', id: 'record-note-hint' }, 'The participant sees this note in their account.'),
          h('textarea', { id: 'record-note', rows: 3, maxLength: 1000, 'aria-describedby': 'record-note-hint' })))),
    h('div', { className: 'dlg__foot' },
      h('p', { className: 'form-status form-status--err', id: 'record-message', role: 'status' }),
      h('button', { type: 'button', className: 'btn btn--ink btn--sm', 'data-close-dialog': '' }, 'Close'),
      h('button', { type: 'submit', className: 'btn btn--red btn--sm', id: 'record-save', form: 'record-form' }, 'Save')));
}

async function loadSummary() {
  const summary = await api.request('GET', '/api/admin/summary');
  const line = (title, counts, labels) => {
    const parts = Object.keys(labels).filter((key) => counts[key]).map((key) => `${counts[key]} ${labels[key].toLowerCase()}`);
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
    return h('div', {}, h('dt', {}, title), h('dd', {}, h('strong', {}, String(total)), h('span', {}, parts.join(', ') || 'none yet')));
  };
  el('summary').replaceChildren(
    line('Registrations', summary.registrations, REGISTRATION_STATUSES),
    line('Abstracts', summary.abstracts, ABSTRACT_STATUSES),
  );
}

async function start() {
  let session;
  try {
    session = await api.session();
  } catch (err) {
    gate(err.message, 'Back to the website');
    return;
  }
  if (!session.authenticated) {
    gate('Sign in with an organizer account to continue.', 'Sign in on the website');
    return;
  }
  if (!session.user.isAdmin) {
    gate(`You are signed in as ${session.user.email}, which is not an organizer account.`, 'Back to my account');
    return;
  }
  pageShell(session.user,
    h('h1', {}, 'Organizer panel'),
    h('dl', { className: 'summary', id: 'summary' }),
    h('nav', { className: 'admin-tabs', 'aria-label': 'Lists' },
      Object.entries(VIEWS).map(([name, { title }]) => h('button', { type: 'button', 'data-view': name, onclick: () => showView(name) }, title))),
    h('div', { id: 'panel' }),
    recordDialog());
  setupDialog(el('record-dialog'));
  showView(view);
  await loadSummary().catch(() => {});
}

start();
loadFonts();
