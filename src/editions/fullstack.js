import '../styles/account.css';
import { AbstractDialog } from '../components/AbstractDialog.js';
import { AuthDialog } from '../components/AuthDialog.js';
import { PortalCard } from '../components/PortalCard.js';
import { initPortalController } from '../controllers/portalController.js';
import { initPostInteractionValidation } from '../lib/validation.js';

/** Self-hosted edition: accounts, registration and abstracts live on our own server. */
export const edition = {
  headerActions: `
        <button type="button" class="nav__linkbtn" id="navAccountBtn" data-open-auth="login">Sign In</button>
        <button type="button" class="btn btn--red btn--sm" data-open-abstract>Submit Abstract</button>`,
  heroActions: `
      <button type="button" class="btn btn--red" data-open-abstract>Submit Abstract</button>
      <button type="button" class="btn btn--line" id="heroAuthBtn" data-open-auth="register">Sign In / Register</button>`,
  tracksIntro: 'Select a conference track to prepare and submit your abstract.',
  registrationHeading: 'Registration & Account',
  registrationLead: 'Create an account to register for the conference and to submit and follow your abstracts.',
  registrationCard: PortalCard,
  dialogs: () => `${AuthDialog()}\n${AbstractDialog()}`,
  start() {
    initPostInteractionValidation();
    initPortalController();
  },
};
