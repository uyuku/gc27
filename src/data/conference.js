/**
 * GC27 conference data: the single source for BOTH editions.
 *
 * Used by the website components, the Node server (server/), the Google Apps
 * Script generator (scripts/build_apps_script.mjs) and the tests. Change a fact
 * here, rebuild, and every edition follows.
 *
 * Where each fact comes from is noted beside it:
 *   [flyer]    original-content/gc27-original-flyer.jpg
 *   [original] original-content/gc27-original.html
 *   [site]     the previous build of this site (previews/before/, src/, server.mjs)
 *
 * Anything the organizers have not supplied yet is `null` or an empty string and
 * marked NOT SUPPLIED. The site then says "to be announced"; it never shows a guess.
 */

/** Deadlines close at 23:59:59 Ankara time (UTC+03:00 all year). [original] date script */
export const CONFERENCE_UTC_OFFSET = '+03:00';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

/** '2027-02-15' -> 'February 15, 2027' */
export function longDate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

/** [original] `key` is what the code refers to; `iso` is the last valid day. */
export const IMPORTANT_DATES = [
  { key: 'abstract', iso: '2027-02-15', label: 'Abstract Submission Deadline' },
  { key: 'notification', iso: '2027-03-30', label: 'Notification of Acceptance' },
  { key: 'earlyBird', iso: '2027-05-15', label: 'Early-Bird Registration' },
  { key: 'registration', iso: '2027-06-30', label: 'Final Registration Deadline' },
].map((item, index) => {
  const [year, month, day] = item.iso.split('-');
  return {
    ...item,
    num: String(index + 1).padStart(2, '0'),
    day,
    month: `${MONTHS[Number(month) - 1]} ${year}`,
    dateLabel: longDate(item.iso),
  };
});

export function importantDate(key) {
  return IMPORTANT_DATES.find((item) => item.key === key);
}

export const CONFERENCE_META = {
  code: 'GC27', // [flyer]
  edition: '2nd International Conference', // [flyer]
  title: 'Green Chemistry & Sustainable Technologies', // [flyer], [original]
  host: 'Hacettepe University', // [flyer]
  department: 'Department of Chemistry', // [site] footer
  campus: 'Beytepe Campus, Ankara', // [flyer]
  addressLines: ['Hacettepe University', 'Beytepe Campus', '06800 Ankara, Turkey'], // [site] footer
  startDate: '2027-08-28', // [flyer]
  endDate: '2027-08-30', // [flyer]
  datesLabel: 'August 28–30, 2027', // [flyer]
  portalDomain: 'gc27.hacettepe.edu.tr', // [original] footer
  abstractDeadlineLabel: importantDate('abstract').dateLabel,

  /** NOT SUPPLIED. Secretariat e-mail address, shown in the footer and wherever people need help. */
  contactEmail: '',
};

export const NAV_LINKS = [ // [site] previews
  { href: '#dates', label: 'Dates' },
  { href: '#tracks', label: 'Tracks' },
  { href: '#speakers', label: 'Speakers' },
  { href: '#registration', label: 'Registration' },
  { href: '#contact', label: 'Contact' },
];

/** [flyer]. `value` is the exact string stored in the database and in Google Forms. */
export const FOCUS_TRACKS = [
  'Green Chemistry',
  'Green Manufacturing & Engineering',
  'Biomass & Wastes as Resources',
  'Alternative Energy',
  'Life-Cycle Assessment',
  'Education & Policies',
  'Green Economy',
].map((title, index) => {
  const num = String(index + 1).padStart(2, '0');
  return { num, title, value: `${num} · ${title}` };
});

export const PRESENTATION_FORMATS = ['Oral Presentation', 'Poster Presentation', 'Flash Talk']; // [site] server.mjs

export const HACETTEPE_MEMBER_CATEGORY = 'Hacettepe University Member'; // [site] server.mjs
export const REGISTRATION_CATEGORIES = ['Academic / Faculty', 'Student / PhD', 'Industry']; // [site] server.mjs
export const ALL_REGISTRATION_CATEGORIES = [HACETTEPE_MEMBER_CATEGORY, ...REGISTRATION_CATEGORIES];

/** Form choices for catering, not a conference fact. Edit freely before opening registration. */
export const DIETARY_OPTIONS = ['No requirement', 'Vegetarian', 'Vegan', 'Halal', 'Gluten-free', 'Other (explain in notes)'];

/**
 * Registration fees. NOT SUPPLIED: every amount is null, so the site says "to be announced".
 *
 * The two tiers follow the published dates: the lower rate applies up to and including the
 * early-bird date [original: "Register by the early-bird date to take the lower rate"].
 * To publish: set `currency` (e.g. 'EUR') and replace every null, then rebuild.
 */
export const FEE_SCHEDULE = {
  currency: null,
  tiers: [
    { id: 'early-bird', label: 'Early-bird', until: importantDate('earlyBird').iso },
    { id: 'standard', label: 'Standard', until: importantDate('registration').iso },
  ],
  amounts: {
    'Hacettepe University Member': { 'early-bird': null, standard: null },
    'Academic / Faculty': { 'early-bird': null, standard: null },
    'Student / PhD': { 'early-bird': null, standard: null },
    Industry: { 'early-bird': null, standard: null },
  },
};

export const SPEAKER_NOTICES = [ // [site] previews
  {
    heading: 'Keynote Speakers',
    copy: 'Invited plenary and keynote speakers will be published here once confirmed by the organizing committee.',
  },
  {
    heading: 'Technical Programme',
    copy: `Session schedules and presentation assignments will be released following the ${importantDate('notification').dateLabel} acceptance notifications.`,
  },
];
