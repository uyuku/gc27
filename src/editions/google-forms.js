import { FormDialog } from '../components/FormDialog.js';
import { FormsCard } from '../components/FormsCard.js';
import { initFormsController } from '../controllers/formsController.js';

/** Static edition: no server, no accounts. Both workflows open Google Forms. */
export const edition = {
  headerActions: `
        <button type="button" class="nav__linkbtn" data-open-form="registration">Register</button>
        <button type="button" class="btn btn--red btn--sm" data-open-form="abstract">Submit Abstract</button>`,
  heroActions: `
      <button type="button" class="btn btn--red" data-open-form="abstract">Submit Abstract</button>
      <button type="button" class="btn btn--line" data-open-form="registration">Register</button>`,
  tracksIntro: 'Select a conference track to submit your abstract.',
  registrationHeading: 'Registration',
  registrationLead: 'Registration is completed through an online form.',
  registrationCard: FormsCard,
  dialogs: FormDialog,
  start: initFormsController,
};
