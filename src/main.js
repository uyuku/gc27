import './styles/tokens.css';
import './styles/base.css';
import './styles/header.css';
import './styles/hero.css';
import './styles/sections.css';
import './styles/dialogs.css';

import { Header } from './components/Header.js';
import { Hero, initHeroContours } from './components/Hero.js';
import { DatesSection } from './components/DatesSection.js';
import { TracksSection, initTracksContours } from './components/TracksSection.js';
import { SpeakersSection } from './components/SpeakersSection.js';
import { RegistrationSection, initRegContours } from './components/RegistrationSection.js';
import { Footer } from './components/Footer.js';
import { AuthDialog } from './components/AuthDialog.js';
import { AbstractDialog } from './components/AbstractDialog.js';

import { initMobileNav, initActiveNavIndicator } from './lib/nav.js';
import { initPostInteractionValidation } from './lib/validation.js';
import { initPortalController } from './controllers/portalController.js';

const root = document.getElementById('app');

root.innerHTML = [
  Header(),
  '<main id="top">',
  Hero(),
  DatesSection(),
  TracksSection(),
  SpeakersSection(),
  RegistrationSection(),
  '</main>',
  Footer(),
  AuthDialog(),
  AbstractDialog(),
].join('\n');

initHeroContours();
initTracksContours();
initRegContours();
initMobileNav();
initActiveNavIndicator();
initPostInteractionValidation();
initPortalController();
