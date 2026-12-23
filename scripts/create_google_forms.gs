/**
 * GC27: creates the registration form and the abstract form in Google Forms.
 *
 * How to use
 *   1. Sign in to the Google account that should own the forms and the answers.
 *   2. Open https://script.google.com, choose "New project", delete the sample code
 *      and paste this whole file.
 *   3. Choose the function createGoogleForms and press Run. Google asks for permission
 *      to manage your forms and spreadsheets; that is what the script does.
 *   4. Open the execution log. Copy the block it prints into src/config/googleForms.js.
 *   5. Follow the short list of manual steps printed below the block.
 *
 * Running it again does not create a second pair; it prints the saved block again.
 * To start over, run forgetForms first (existing forms and answers are not deleted).
 *
 * The part between BEGIN DATA and END DATA comes from src/data/conference.js.
 * Change facts there and run "npm run apps-script"; do not edit that part by hand.
 */

// BEGIN DATA
var GC27 = {
  "code": "GC27",
  "host": "Hacettepe University",
  "themeColor": "#EC1C24",
  "registrationIntro": "2nd International Conference on Green Chemistry & Sustainable Technologies (GC27)\nAugust 28–30, 2027, Hacettepe University, Beytepe Campus, Ankara\n\nEarly-bird registration: until May 15, 2027\nFinal registration deadline: June 30, 2027\nRegistration fees: to be announced.",
  "abstractIntro": "2nd International Conference on Green Chemistry & Sustainable Technologies (GC27)\nAugust 28–30, 2027, Hacettepe University, Beytepe Campus, Ankara\n\nAbstract submission deadline: February 15, 2027\nNotification of acceptance: March 30, 2027",
  "categories": [
    "Hacettepe University Member",
    "Academic / Faculty",
    "Student / PhD",
    "Industry"
  ],
  "memberCategory": "Hacettepe University Member",
  "dietary": [
    "No requirement",
    "Vegetarian",
    "Vegan",
    "Halal",
    "Gluten-free",
    "Other (explain in notes)"
  ],
  "notesMax": 300,
  "tracks": [
    "01 · Green Chemistry",
    "02 · Green Manufacturing & Engineering",
    "03 · Biomass & Wastes as Resources",
    "04 · Alternative Energy",
    "05 · Life-Cycle Assessment",
    "06 · Education & Policies",
    "07 · Green Economy"
  ],
  "formats": [
    "Oral Presentation",
    "Poster Presentation",
    "Flash Talk"
  ],
  "minWords": 10,
  "maxWords": 300,
  "logoPng": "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"
};
// END DATA

function createGoogleForms() {
  var store = PropertiesService.getScriptProperties();
  var saved = store.getProperty('GC27_RESULT');
  if (saved) {
    Logger.log('The forms already exist. Run forgetForms first if you want a new pair.\n\n' + saved);
    return;
  }

  var registration = buildRegistrationForm_();
  var abstracts = buildAbstractForm_();
  var result = [
    '===== Paste into src/config/googleForms.js, replacing "export const GOOGLE_FORMS = ..." =====',
    '',
    configBlock_(registration, abstracts),
    '',
    '===== Your links =====',
    'Registration form (edit):   ' + registration.editUrl,
    'Registration answers:       ' + registration.sheetUrl,
    'Abstract form (edit):       ' + abstracts.editUrl,
    'Abstract answers:           ' + abstracts.sheetUrl,
    '',
    '===== Manual steps (Google offers no script command for these) =====',
    '1. In each form choose "Publish" and check that responders are set to "Anyone with the link".',
    '   University accounts often limit forms to people inside the university.',
    '2. In each form open "Customise theme": upload assets/google-forms/header-1600x400.jpg as the',
    '   header and enter the colour ' + GC27.themeColor + '.',
    '3. Optional: add a "File upload" question to the abstract form. People must then sign in to',
    '   Google, and such a form cannot be shown inside another website, so also set',
    '   embed: false for the abstract form in src/config/googleForms.js.',
    '4. Open both forms in a private browser window and send one test answer each.'
  ].join('\n');
  store.setProperty('GC27_RESULT', result);
  Logger.log(result);
}

function forgetForms() {
  PropertiesService.getScriptProperties().deleteProperty('GC27_RESULT');
  Logger.log('Done. createGoogleForms will now create a new pair. The old forms are still in Google Drive.');
}

function buildRegistrationForm_() {
  var form = newForm_('Conference Registration', GC27.registrationIntro,
    'Thank you. We have received your registration for ' + GC27.code + '. This is not a payment receipt.');

  addText_(form, 'Full name', '', true);
  addEmail_(form);
  addText_(form, 'University or institution', '', true);
  var category = form.addMultipleChoiceItem();
  category.setTitle('Registration category')
    .setHelpText('For "' + GC27.memberCategory + '", please use your @hacettepe.edu.tr or @ogrenci.hacettepe.edu.tr address above.')
    .setChoiceValues(GC27.categories)
    .setRequired(true);
  form.addListItem()
    .setTitle('Dietary requirement')
    .setChoiceValues(GC27.dietary)
    .setRequired(true);
  form.addParagraphTextItem()
    .setTitle('Notes for the organizers')
    .setHelpText('Optional.')
    .setValidation(FormApp.createParagraphTextValidation()
      .setHelpText('Please use at most ' + GC27.notesMax + ' characters.')
      .requireTextLengthLessThanOrEqualTo(GC27.notesMax)
      .build());

  return finish_(form, 'registration answers', { category: entryId_(form, category, GC27.categories[0]) });
}

function buildAbstractForm_() {
  var form = newForm_('Abstract Submission', GC27.abstractIntro,
    'Thank you. We have received your abstract for ' + GC27.code + '.');
  form.setShowLinkToRespondAgain(true);

  form.addSectionHeaderItem().setTitle('Submitting author');
  addText_(form, 'Full name', '', true);
  addEmail_(form);

  form.addSectionHeaderItem().setTitle('Abstract');
  var track = form.addListItem();
  track.setTitle('Focus track').setChoiceValues(GC27.tracks).setRequired(true);
  form.addMultipleChoiceItem()
    .setTitle('Presentation format')
    .setChoiceValues(GC27.formats)
    .setRequired(true);
  addText_(form, 'Abstract title', '', true);
  addText_(form, 'Authors', 'All authors, in the order they should be printed.', true);
  addText_(form, 'Affiliations', 'The authors\' universities or institutions.', true);
  addText_(form, 'Keywords', 'Optional. Separate them with commas.', false);
  form.addParagraphTextItem()
    .setTitle('Abstract text')
    .setHelpText('In English, between ' + GC27.minWords + ' and ' + GC27.maxWords + ' words.')
    .setRequired(true)
    .setValidation(FormApp.createParagraphTextValidation()
      .setHelpText('Please write between ' + GC27.minWords + ' and ' + GC27.maxWords + ' words.')
      .requireTextMatchesPattern('^\\s*(\\S+\\s+){' + (GC27.minWords - 1) + ',' + (GC27.maxWords - 1) + '}\\S+\\s*$')
      .build());

  return finish_(form, 'abstract answers', { track: entryId_(form, track, GC27.tracks[0]) });
}

function newForm_(name, intro, thanks) {
  var form = FormApp.create(GC27.code + ' ' + name);
  form.setDescription(intro);
  form.setConfirmationMessage(thanks);
  form.setAllowResponseEdits(true); // people get a link to correct their own answer
  form.setPublishingSummary(false); // answers stay private
  form.addImageItem()
    .setTitle(GC27.host)
    .setImage(Utilities.newBlob(Utilities.base64Decode(GC27.logoPng), 'image/png', 'hacettepe-university.png'))
    .setAlignment(FormApp.Alignment.CENTER)
    .setWidth(420);
  return form;
}

function addText_(form, title, help, required) {
  var item = form.addTextItem().setTitle(title).setRequired(required);
  if (help) item.setHelpText(help);
}

/** A plain question instead of Google's own address collection, so nobody needs a Google account. */
function addEmail_(form) {
  form.addTextItem()
    .setTitle('Email address')
    .setRequired(true)
    .setValidation(FormApp.createTextValidation()
      .setHelpText('Please enter a valid email address.')
      .requireTextIsEmail()
      .build());
}

/** The question number the website needs to pre-select an answer, read from a pre-filled link. */
function entryId_(form, item, sample) {
  var link = form.createResponse().withItemResponse(item.createResponse(sample)).toPrefilledUrl();
  var match = /[?&]entry\.(\d+)=/.exec(link);
  return match ? 'entry.' + match[1] : '';
}

function finish_(form, sheetName, entries) {
  var sheet = SpreadsheetApp.create(GC27.code + ' ' + sheetName);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());
  // Newer forms start as drafts and must be published before people can answer.
  if (form.supportsAdvancedResponderPermissions()) form.setPublished(true);
  return { url: form.getPublishedUrl(), editUrl: form.getEditUrl(), sheetUrl: sheet.getUrl(), entries: entries };
}

function configBlock_(registration, abstracts) {
  return [
    'export const GOOGLE_FORMS = {',
    '  registration: {',
    '    url: \'' + registration.url + '\',',
    '    embed: true,',
    '    entries: { category: \'' + registration.entries.category + '\' },',
    '  },',
    '  abstract: {',
    '    url: \'' + abstracts.url + '\',',
    '    embed: true,',
    '    entries: { track: \'' + abstracts.entries.track + '\' },',
    '  },',
    '};'
  ].join('\n');
}
