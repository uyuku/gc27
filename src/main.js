import './styles/tokens.css';
import './styles/base.css';
import './styles/header.css';
import './styles/hero.css';
import './styles/sections.css';
import './styles/dialogs.css';

// Resolved at build time to src/editions/google-forms.js or src/editions/fullstack.js,
// so neither bundle contains the other edition's code.
import { edition } from '#edition';

import { Header } from './components/Header.js';
import { Hero } from './components/Hero.js';
import { DatesSection } from './components/DatesSection.js';
import { TracksSection } from './components/TracksSection.js';
import { SpeakersSection } from './components/SpeakersSection.js';
import { RegistrationSection } from './components/RegistrationSection.js';
import { Footer } from './components/Footer.js';
import { loadFonts } from './lib/fonts.js';
import { initActiveNavIndicator, initMobileNav } from './lib/nav.js';

document.getElementById('app').innerHTML = [
  Header({ actions: edition.headerActions }),
  '<main id="top">',
  Hero({ actions: edition.heroActions }),
  DatesSection(),
  TracksSection({ intro: edition.tracksIntro }),
  SpeakersSection(),
  RegistrationSection({ heading: edition.registrationHeading, lead: edition.registrationLead, card: edition.registrationCard() }),
  '</main>',
  Footer({ registrationLabel: edition.registrationHeading }),
  edition.dialogs(),
].join('\n');

initMobileNav();
initActiveNavIndicator();
edition.start();
loadFonts();
