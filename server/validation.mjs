import { randomBytes } from 'node:crypto';
import {
  ALL_REGISTRATION_CATEGORIES, DIETARY_OPTIONS, FOCUS_TRACKS, PRESENTATION_FORMATS,
} from '../src/data/conference.js';
import { ABSTRACT_RULES, NAME_RULES, PASSWORD_RULES, REGISTRATION_RULES, countWords } from '../src/data/rules.js';
import { HttpError } from './http.mjs';

const TRACKS = new Set(FOCUS_TRACKS.map((track) => track.value));
const FORMATS = new Set(PRESENTATION_FORMATS);
const CATEGORIES = new Set(ALL_REGISTRATION_CATEGORIES);
const DIETARY = new Set(DIETARY_OPTIONS);

// Control characters, and the invisible direction overrides used to disguise text.
const UNSAFE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

const fail = (message) => { throw new HttpError(400, message); };

/** One line of text. Too long is an error: silently cutting somebody's title is worse. */
function line(value, label, max) {
  const text = typeof value === 'string'
    ? value.normalize('NFC').replace(UNSAFE, '').replace(/\s+/gu, ' ').trim()
    : '';
  if (text.length > max) fail(`${label} is too long (${text.length} of ${max} characters).`);
  return text;
}

export function email(value) {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  const valid = text.length <= 254
    && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/.test(text);
  if (!valid) fail('Please enter a valid email address.');
  return text;
}

export function password(value) {
  const text = typeof value === 'string' ? value : '';
  if (text.length < PASSWORD_RULES.min || text.length > PASSWORD_RULES.max) {
    fail(`Password must be between ${PASSWORD_RULES.min} and ${PASSWORD_RULES.max} characters.`);
  }
  return text;
}

export function account(body, isHacettepe) {
  const fullName = line(body.fullName, 'Full name', NAME_RULES.max);
  if (fullName.length < NAME_RULES.min) fail('Please enter your full name.');
  let affiliation = line(body.affiliation, 'Affiliation', REGISTRATION_RULES.affiliationMax);
  if (isHacettepe && affiliation.length < 2) affiliation = 'Hacettepe University';
  if (affiliation.length < 2) fail('Please enter your university or institution.');
  return { fullName, affiliation };
}

export function abstract(body) {
  const status = body.status === undefined ? 'submitted' : body.status;
  if (status !== 'draft' && status !== 'submitted') fail('An abstract is saved either as a draft or as submitted.');

  const track = line(body.track, 'Track', 80);
  if (!TRACKS.has(track)) fail('Please choose a valid track.');
  const presentationFormat = line(body.presentationFormat, 'Presentation format', 60);
  if (!FORMATS.has(presentationFormat)) fail(`Please choose ${PRESENTATION_FORMATS.join(', ')}.`);

  const title = line(body.title, 'Title', ABSTRACT_RULES.titleMax);
  if (title.length < ABSTRACT_RULES.titleMin) fail(`Abstract title must be at least ${ABSTRACT_RULES.titleMin} characters.`);
  const authors = line(body.authors, 'Author list', ABSTRACT_RULES.authorsMax);
  const affiliation = line(body.affiliation, 'Affiliation', ABSTRACT_RULES.affiliationMax);
  const keywords = line(body.keywords, 'Keywords', ABSTRACT_RULES.keywordsMax);
  const text = typeof body.body === 'string'
    ? body.body.normalize('NFC').replace(/\r\n?/g, '\n').replace(UNSAFE, '').trim()
    : '';
  if (text.length > ABSTRACT_RULES.maxChars) fail(`Abstract text is too long (${text.length} of ${ABSTRACT_RULES.maxChars} characters).`);
  const words = countWords(text);
  if (words > ABSTRACT_RULES.maxWords) fail(`Abstract text exceeds the ${ABSTRACT_RULES.maxWords}-word limit.`);

  // A draft may be incomplete; only the title is needed to find it again.
  if (status === 'submitted') {
    if (authors.length < 2) fail('Please list the author(s).');
    if (affiliation.length < 2) fail('Please include the affiliation.');
    if (words < ABSTRACT_RULES.minWords) fail(`Abstract text must be at least ${ABSTRACT_RULES.minWords} words.`);
  }
  return { status, track, presentationFormat, title, authors, affiliation, keywords, body: text };
}

export function registration(body, fallbackAffiliation) {
  const category = line(body.category, 'Category', 60);
  if (!CATEGORIES.has(category)) fail('Please select a valid registration category.');
  const dietary = body.dietary === undefined ? DIETARY_OPTIONS[0] : line(body.dietary, 'Dietary requirement', 60);
  if (!DIETARY.has(dietary)) fail('Please select a valid dietary option.');
  const affiliation = line(body.affiliation, 'Affiliation', REGISTRATION_RULES.affiliationMax) || fallbackAffiliation;
  if (affiliation.length < 2) fail('Please include your affiliation.');
  return { category, dietary, affiliation, notes: line(body.notes, 'Notes', REGISTRATION_RULES.notesMax) };
}

export const note = (value) => line(value, 'Note', 1000);

/** e.g. GC27-4F0A9C for abstracts, GC27-R-4F0A9C for registrations. */
export function referenceCode(prefix) {
  return `${prefix}-${randomBytes(3).toString('hex').toUpperCase()}`;
}
