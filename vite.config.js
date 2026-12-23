import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { CONFERENCE_META, IMPORTANT_DATES } from './src/data/conference.js';
import { escapeHtml } from './src/lib/dom.js';
import { inspectForm } from './src/lib/googleForms.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const EDITIONS = {
  'google-forms': { outDir: 'dist-google-forms', base: './', pages: { index: 'index.html' } },
  fullstack: { outDir: 'dist-fullstack', base: '/', pages: { index: 'index.html', admin: 'admin.html' } },
};

/** Fills the page title, description and no-JavaScript text from conference.js. */
function conferenceHtml() {
  const { code, title, edition, datesLabel, campus, host, contactEmail } = CONFERENCE_META;
  const values = {
    GC27_TITLE: `${code} · ${title} · ${host}`,
    GC27_DESCRIPTION: `${edition} on ${title} (${code}). ${datesLabel}, ${host}, ${campus}.`,
  };
  const noscript = [
    `<h1>${escapeHtml(edition)} on ${escapeHtml(title)} (${escapeHtml(code)})</h1>`,
    `<p>${escapeHtml(`${datesLabel}, ${host}, ${campus}`)}</p>`,
    `<ul>${IMPORTANT_DATES.map((date) => `<li>${escapeHtml(`${date.label}: ${date.dateLabel}`)}</li>`).join('')}</ul>`,
    contactEmail ? `<p>${escapeHtml(contactEmail)}</p>` : '',
    '<p>Please turn on JavaScript to use this website.</p>',
  ].join('');
  return {
    name: 'gc27-conference-html',
    /** The server answers /admin; make the development server do the same. */
    configureServer({ middlewares }) {
      middlewares.use((req, _res, next) => {
        if (req.url === '/admin') req.url = '/admin.html';
        next();
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html
        .replace(/%(GC27_\w+)%/g, (_, key) => escapeHtml(values[key]))
        .replace('<!--gc27-noscript-->', `<noscript>${noscript}</noscript>`),
    },
  };
}

/** Tells the organizers at build time whether the pasted Google Forms links are usable. */
function checkGoogleForms(configFile) {
  return {
    name: 'gc27-google-forms-check',
    async buildStart() {
      const { GOOGLE_FORMS } = await import(`file://${configFile.replaceAll('\\', '/').replace(/^(?!\/)/, '/')}`);
      for (const name of ['registration', 'abstract']) {
        const form = inspectForm(GOOGLE_FORMS[name]);
        if (form.state === 'invalid') this.error(`src/config/googleForms.js, ${name}: ${form.reason}`);
        if (form.state === 'unset') this.warn(`The ${name} form has no link yet. The website will say that it opens soon.`);
      }
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const edition = process.env.VITE_APP_MODE || (command === 'build' || mode in EDITIONS ? mode : 'fullstack');
  const settings = EDITIONS[edition === 'production' ? 'fullstack' : edition];
  if (!settings) throw new Error(`Unknown edition "${edition}". Use google-forms or fullstack.`);
  const name = settings === EDITIONS.fullstack ? 'fullstack' : 'google-forms';
  // The tests point this at their own file to build with links filled in.
  const formsConfig = resolve(root, process.env.GC27_FORMS_CONFIG || 'src/config/googleForms.js');
  const apiPort = Number(process.env.PORT) || 3000;

  return {
    root,
    base: settings.base,
    plugins: [conferenceHtml(), ...(name === 'google-forms' ? [checkGoogleForms(formsConfig)] : [])],
    resolve: {
      alias: {
        '#edition': resolve(root, `src/editions/${name}.js`),
        '#google-forms-config': formsConfig,
      },
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
      ...(name === 'fullstack' ? { proxy: { '/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false } } } : {}),
    },
    preview: { host: '127.0.0.1', port: 4173 },
    build: {
      outDir: process.env.GC27_OUT_DIR || settings.outDir,
      emptyOutDir: true,
      rollupOptions: {
        input: Object.fromEntries(Object.entries(settings.pages).map(([key, file]) => [key, resolve(root, file)])),
      },
    },
  };
});
