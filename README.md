# GC27 conference website

Website of the 2nd International Conference on Green Chemistry & Sustainable Technologies (GC27), Hacettepe University, August 28–30, 2027.

One source, two editions. They look the same; they differ in how registrations and abstracts are collected.

| | Mode A: Google Forms | Mode B: full-stack |
|---|---|---|
| Hosting | Any static web space, GitHub Pages included | A server with Node.js or Docker |
| Registration and abstracts | Two Google Forms, opened inside the site | Participant accounts with email verification and a sign-in code |
| Organizers work in | Google Sheets | The organizer panel at `/admin`, with CSV and JSON export |
| Needs | A Google account that owns the forms | An SMTP mail account and a domain with HTTPS |
| Build | `npm run build:google-forms` | `npm run build:fullstack` |

Requirement for both: Node.js 22.13 or newer (24 LTS recommended). Run `npm ci` once.

## Before going live

These facts were not in the source material. The site shows "to be announced" or leaves them out until they are filled in. Edit `src/data/conference.js`, then rebuild.

| What | Where |
|---|---|
| Secretariat email address | `CONFERENCE_META.contactEmail` |
| Registration fees and currency | `FEE_SCHEDULE` (shown only when every amount is filled in) |
| Keynote speakers and programme | `SPEAKER_NOTICES` |
| Please confirm: categories, presentation formats, dietary options | same file |

`src/data/conference.js` is the only place for dates, tracks, categories and fees. The website, the server and the Google Forms script all read it.

## Mode A: static site with Google Forms

1. **Create the forms.** Follow the steps at the top of `scripts/create_google_forms.gs`: paste it into <https://script.google.com>, run `createGoogleForms`, and copy the block it prints into `src/config/googleForms.js`. If you have changed `conference.js`, run `npm run apps-script` first.
2. **Finish by hand** what Google offers no script command for:
   - Publish each form for "Anyone with the link".
   - Theme: header image `assets/google-forms/header-1600x400.jpg`, colour `#EC1C24`.
   - Optional file upload question. It makes people sign in to Google, and such a form cannot be shown inside another site, so also set `embed: false` for the abstract form.
3. **Build and check.**

   ```
   npm run build:google-forms
   npm run preview:google-forms      # http://127.0.0.1:4173
   ```
4. **Publish** the contents of `dist-google-forms/`. All paths are relative, so a sub-folder such as `https://name.github.io/gc27/` works.

Until the links are filled in, the site says that the forms open soon. The build stops if a link is not a usable form address.

## Mode B: full-stack site

### Try it on your own computer

```
npm run build:fullstack
npm start                            # http://127.0.0.1:3000
```

Without mail settings the server runs in preview mode: nothing is sent, and codes appear on screen. It refuses to start that way on an address other people can reach.

### Run it for real

```
cp .env.example .env                 # then fill it in; every setting is explained there
docker compose up -d --build
```

Without Docker: `npm ci`, `npm run build:fullstack`, then keep `npm start` running with a service manager such as systemd.

Either way, put a reverse proxy with HTTPS in front of port 3000. It must pass on the `Host`, `X-Forwarded-For` and `X-Forwarded-Proto` headers and allow uploads of 6 MB. For nginx:

```
location / {
  proxy_pass http://127.0.0.1:3000;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
  client_max_body_size 6m;
}
```

### Organizers

There is no default organizer and no default password. The person creates a normal account on the site and verifies the address. Then either list the address in `GC27_ADMIN_EMAILS`, or run:

```
npm run admin -- grant person@example.org        # also: list, revoke
docker compose exec gc27 node scripts/admin.mjs grant person@example.org
```

In the panel they can search and filter, change a status, leave a note for the participant, download abstract files, and export what the current filter shows. Changes and exports are recorded in the `admin_audit` table.

### Data

Everything is in one folder: `storage/`, or the `gc27-data` volume with Docker. It holds the SQLite database and the uploaded files. For a backup, stop the server and copy the whole folder. A database from the previous version is upgraded at the first start; copy it beforehand.

Run a single server process per database.

## Development and tests

```
npm run dev                          # Mode B with live reload, http://127.0.0.1:5173
npm run dev:google-forms             # Mode A with live reload
npm test                             # builds both editions, then runs every test
```

| Folder | Contents |
|---|---|
| `src/data/` | Conference facts and the rules shared by browser and server |
| `src/config/` | The two Google Forms links |
| `src/editions/` | What differs between Mode A and Mode B |
| `src/components/`, `controllers/`, `styles/` | The website |
| `src/admin/` | The organizer panel |
| `server.mjs`, `server/` | The server. It uses only what ships with Node.js |
| `tests/` | Automated tests |
| `scripts/` | Google Forms script, organizer command line, earlier design tools |
| `previews/` | Screenshots; people and abstracts in them are made up. `before/` shows the earlier version |
| `original-content/`, `references/`, `assets/` | Source material |

Colours: Hacettepe red `#EC1C24`, dark green `#0E2A1D`. Buttons with white text use `#E81A22`, the closest red that is readable enough (4.5:1).
