/**
 * Submission rules shared by the browser and the server, so a form never accepts
 * something the server rejects. Plain ES module: no browser or Node APIs.
 */
import {
  CONFERENCE_UTC_OFFSET, FEE_SCHEDULE, IMPORTANT_DATES, importantDate,
} from './conference.js';

export const ABSTRACT_RULES = {
  minWords: 10,
  maxWords: 300,
  maxChars: 6000,
  titleMin: 5,
  titleMax: 240,
  authorsMax: 300,
  affiliationMax: 240,
  keywordsMax: 200,
};

export const REGISTRATION_RULES = { affiliationMax: 180, notesMax: 300 };
export const PASSWORD_RULES = { min: 8, max: 128 };
export const NAME_RULES = { min: 2, max: 120 };

export const UPLOAD_RULES = {
  extensions: ['.pdf', '.docx'],
  maxBytes: 5 * 1024 * 1024,
};

export const ABSTRACT_STATUSES = {
  draft: 'Draft',
  submitted: 'Submitted',
  'under-review': 'Under review',
  accepted: 'Accepted',
  rejected: 'Not accepted',
  withdrawn: 'Withdrawn',
};
/** What an organizer may set. Drafts are private; withdrawing is the author's decision. */
export const REVIEW_STATUSES = ['submitted', 'under-review', 'accepted', 'rejected'];
/** Authors may change an abstract until review starts. */
export const AUTHOR_EDITABLE_STATUSES = ['draft', 'submitted'];

export const REGISTRATION_STATUSES = {
  registered: 'Received',
  'awaiting-payment': 'Awaiting payment',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
};

export function countWords(text) {
  const trimmed = String(text ?? '').trim();
  return trimmed ? trimmed.split(/\s+/u).length : 0;
}

/** Last millisecond of a calendar day in Ankara. */
export function endOfDay(iso) {
  return Date.parse(`${iso}T23:59:59.999${CONFERENCE_UTC_OFFSET}`);
}

export function isAbstractOpen(now = Date.now()) {
  return now <= endOfDay(importantDate('abstract').iso);
}

export function isRegistrationOpen(now = Date.now()) {
  return now <= endOfDay(importantDate('registration').iso);
}

/** 'past' | 'next' | 'upcoming' for each important date. */
export function dateStates(now = Date.now()) {
  const firstOpen = IMPORTANT_DATES.findIndex((item) => now <= endOfDay(item.iso));
  return IMPORTANT_DATES.map((_, index) => {
    if (firstOpen === -1 || index < firstOpen) return 'past';
    return index === firstOpen ? 'next' : 'upcoming';
  });
}

export function feeTierAt(now = Date.now(), schedule = FEE_SCHEDULE) {
  const tier = schedule.tiers.find((item) => now <= endOfDay(item.until));
  return (tier ?? schedule.tiers.at(-1)).id;
}

export function feeTierLabel(id, schedule = FEE_SCHEDULE) {
  return schedule.tiers.find((tier) => tier.id === id)?.label ?? id;
}

/** True once a currency and every amount are filled in. A half-filled table is never shown. */
export function feesPublished(schedule = FEE_SCHEDULE) {
  return Boolean(schedule.currency) && Object.values(schedule.amounts)
    .every((row) => schedule.tiers.every((tier) => typeof row[tier.id] === 'number'));
}

export function formatFee(category, tierId, schedule = FEE_SCHEDULE) {
  const amount = schedule.amounts[category]?.[tierId];
  if (!feesPublished(schedule) || typeof amount !== 'number') return 'To be announced';
  return `${schedule.currency} ${amount.toLocaleString('en-GB')}`;
}

const HACETTEPE_DOMAINS = { 'hacettepe.edu.tr': 'staff', 'ogrenci.hacettepe.edu.tr': 'student' };

export function classifyEmailDomain(email) {
  const normalized = String(email || '').trim().toLowerCase();
  const at = normalized.lastIndexOf('@');
  if (at <= 0) return { isHacettepe: false, domain: '', role: 'external' };
  const domain = normalized.slice(at + 1);
  const isHacettepe = Object.hasOwn(HACETTEPE_DOMAINS, domain);
  return { isHacettepe, domain, role: isHacettepe ? HACETTEPE_DOMAINS[domain] : 'external' };
}
