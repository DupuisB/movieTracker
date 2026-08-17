# Movie Tracker Deluxe 🎬

Track the films you watch in a Google Sheet you own, with a real UI on top of it.

Search a film, click add, tweak your rating and notes — a row appears in your spreadsheet
with poster, trailer, director, cast, genres, runtime, and IMDb / Rotten Tomatoes scores
filled in automatically.

The spreadsheet **is** the database. Nothing is hosted anywhere else, there is no account
to create, and if the app ever breaks you still have a perfectly good spreadsheet.

## 🎁 Using it (for anyone with a copy of the sheet)

The script is bound to the spreadsheet, so copying the sheet copies the app with it.
There is no deployment step.

1. **Copy the spreadsheet** (File > Make a copy).
2. **Reload the copy.** A `🎬 Movie Tracker` menu appears in the menu bar.
3. **`🎬 Movie Tracker > Configurer les clés API`** — paste a free
   [TMDB API key](https://www.themoviedb.org/settings/api). Optionally add an
   [OMDb key](https://www.omdbapi.com/apikey.aspx) for IMDb / RT scores.
4. **`🎬 Movie Tracker > Ouvrir l'application`.** Done.

Google will ask you to authorise the script the first time (it only requests access to
this one spreadsheet, plus outbound requests to the film APIs).

### Why the API key step can't be automated

Script Properties are not copied along with the spreadsheet, so each copy needs its own
key. That's deliberate: your own key means your own quota, and no shared backend for
anyone to depend on or abuse.

### Your sheet, your column names

Tab and column names are matched loosely — accents, case, and extra spaces are ignored,
and common aliases are accepted (`REALISATEUR` / `Director`, `TITRE FILM` / `Title`,
`DUREE` / `Runtime`, and so on). If a column the app wants is genuinely missing, it says
so instead of silently dropping the data.

## 🛠️ Development

- `src/` — frontend source (TypeScript, CSS, HTML)
- `Code.ts` — Apps Script backend

```bash
npm install
npm run dev     # local dev server (google.script.run is unavailable unless mocked)
npm run build   # bundle to a single dist/index.html, copied to ./index.html
```

Apps Script has no module system, so the build exists to flatten things into what it
expects: Vite + `vite-plugin-singlefile` inline all CSS and JS into one `index.html`, and
`tsc -p tsconfig.gas.json` transpiles `Code.ts` to a flat `Code.js`. `.claspignore`
excludes everything else, so only those two generated files reach Google.

Type checking is separate from the build: `npx tsc -p tsconfig.json --noEmit`.

### Deploying (maintainer only)

```bash
npx clasp push
```

Pushing to `main` does this automatically via GitHub Actions, which needs a `CLASP_TOKEN`
repository secret containing your `~/.clasprc.json` (run `npx clasp login` first).

Note that copies are forks: they will not receive updates pushed here.

## 📂 Structure

```
├── src/                # Frontend source
│   ├── main.ts         # Frontend logic
│   ├── style.css       # Styles
│   └── index.html      # Entry point
├── Code.ts             # Backend logic (menu, sheet I/O, TMDB + OMDb)
├── appsscript.json     # Apps Script manifest
├── vite.config.ts      # Frontend bundling
├── tsconfig.gas.json   # Backend transpilation
└── .claspignore        # Keeps sources out of the Apps Script project
```
