import { ALL_REGISTRATION_CATEGORIES, FEE_SCHEDULE, importantDate, longDate } from '../data/conference.js';
import { feesPublished, formatFee } from '../data/rules.js';
import { escapeHtml } from '../lib/dom.js';

/** The two registration dates, and the fee table as soon as every fee is filled in. */
export function RegistrationTerms(schedule = FEE_SCHEDULE) {
  if (!feesPublished(schedule)) {
    return `
      <dl class="terms">
        <div><dt>Early-bird registration</dt><dd>${escapeHtml(importantDate('earlyBird').dateLabel)}</dd></div>
        <div><dt>Final registration deadline</dt><dd>${escapeHtml(importantDate('registration').dateLabel)}</dd></div>
        <div><dt>Registration fees</dt><dd>To be announced</dd></div>
      </dl>`;
  }
  const head = schedule.tiers.map(
    (tier) => `<th scope="col">${escapeHtml(tier.label)}<small>until ${escapeHtml(longDate(tier.until))}</small></th>`,
  ).join('');
  const rows = ALL_REGISTRATION_CATEGORIES.map((category) => `
          <tr><th scope="row">${escapeHtml(category)}</th>${schedule.tiers.map((tier) => `<td>${escapeHtml(formatFee(category, tier.id, schedule))}</td>`).join('')}</tr>`).join('');
  return `
      <table class="fees">
        <caption>Registration fees per person</caption>
        <thead><tr><td></td>${head}</tr></thead>
        <tbody>${rows}
        </tbody>
      </table>`;
}

/** `card` is trusted markup from the edition file. */
export function RegistrationSection({ heading, lead, card }) {
  return `
<section class="sec reg" id="registration" aria-labelledby="reg-h">
  <div class="wrap reg__grid">
    <div>
      <p class="kicker">Registration</p>
      <h2 id="reg-h">${escapeHtml(heading)}</h2>
      <p class="reg__lead">${escapeHtml(lead)}</p>${RegistrationTerms()}
    </div>
    ${card}
  </div>
</section>`;
}
