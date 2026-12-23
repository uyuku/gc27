const HREF = 'https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;0,8..60,700;1,8..60,400&family=Schibsted+Grotesk:wght@400;500;600;700;800&display=swap';

/** Loaded after the page is drawn: if Google Fonts is slow or blocked, the page still appears at once in system fonts. */
export function loadFonts() {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = HREF;
  document.head.append(link);
}
