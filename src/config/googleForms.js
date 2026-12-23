/**
 * Google Forms edition: paste your two form links here, then run
 *
 *   npm run build:google-forms
 *
 * Quickest way: run scripts/create_google_forms.gs once in Google Apps Script. It
 * creates both forms and prints this whole block, filled in, ready to paste.
 *
 * By hand: `url` is the link respondents use ("Send" > link), like
 *   https://docs.google.com/forms/d/e/1FAIpQL.../viewform
 * `entries` are optional. They let the website pre-select an answer. Find them with
 * "Get pre-filled link" in the form's menu: the link contains entry.123456789=...
 *
 * While `url` is empty the website says the form opens soon.
 * Set `embed: false` to open a form in a new tab instead of inside the website. That is
 * needed if the form asks people to sign in to Google (for example for a file upload).
 */
export const GOOGLE_FORMS = {
  registration: {
    url: '',
    embed: true,
    entries: { category: '' },
  },
  abstract: {
    url: '',
    embed: true,
    entries: { track: '' },
  },
};
