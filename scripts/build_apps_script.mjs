/**
 * Refreshes the DATA block of scripts/create_google_forms.gs from src/data/conference.js.
 *   npm run apps-script              write the file
 *   npm run apps-script -- --check   only report whether it is up to date
 */
import { readFileSync, writeFileSync } from 'node:fs';
import {
  ALL_REGISTRATION_CATEGORIES, CONFERENCE_META, DIETARY_OPTIONS, FEE_SCHEDULE, FOCUS_TRACKS,
  HACETTEPE_MEMBER_CATEGORY, PRESENTATION_FORMATS, importantDate,
} from '../src/data/conference.js';
import { ABSTRACT_RULES, REGISTRATION_RULES, feesPublished, formatFee } from '../src/data/rules.js';

const file = new URL('./create_google_forms.gs', import.meta.url);
const logo = readFileSync(new URL('../assets/google-forms/logo.png', import.meta.url));

const {
  code, edition, title, datesLabel, host, campus, contactEmail,
} = CONFERENCE_META;
const about = [`${edition} on ${title} (${code})`, `${datesLabel}, ${host}, ${campus}`].join('\n');
const contact = contactEmail ? `\n\nQuestions: ${contactEmail}` : '';
const fees = feesPublished()
  ? ALL_REGISTRATION_CATEGORIES.map((category) => `${category}: ${FEE_SCHEDULE.tiers.map((tier) => `${tier.label} ${formatFee(category, tier.id)}`).join(', ')}`).join('\n')
  : 'Registration fees: to be announced.';

const data = {
  code,
  host,
  themeColor: '#EC1C24',
  registrationIntro: `${about}\n\nEarly-bird registration: until ${importantDate('earlyBird').dateLabel}\nFinal registration deadline: ${importantDate('registration').dateLabel}\n${fees}${contact}`,
  abstractIntro: `${about}\n\nAbstract submission deadline: ${importantDate('abstract').dateLabel}\nNotification of acceptance: ${importantDate('notification').dateLabel}${contact}`,
  categories: ALL_REGISTRATION_CATEGORIES,
  memberCategory: HACETTEPE_MEMBER_CATEGORY,
  dietary: DIETARY_OPTIONS,
  notesMax: REGISTRATION_RULES.notesMax,
  tracks: FOCUS_TRACKS.map((track) => track.value),
  formats: PRESENTATION_FORMATS,
  minWords: ABSTRACT_RULES.minWords,
  maxWords: ABSTRACT_RULES.maxWords,
  logoPng: logo.toString('base64'),
};

const current = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const updated = current.replace(
  /(\/\/ BEGIN DATA\n)[\s\S]*?(\/\/ END DATA\n)/,
  (_, begin, end) => `${begin}var GC27 = ${JSON.stringify(data, null, 2)};\n${end}`,
);

if (process.argv.includes('--check')) {
  if (updated !== current) {
    console.error('scripts/create_google_forms.gs is out of date. Run: npm run apps-script');
    process.exit(1);
  }
  console.log('scripts/create_google_forms.gs is up to date.');
} else {
  writeFileSync(file, updated);
  console.log('scripts/create_google_forms.gs updated.');
}
