// --- Interfaces ---

interface Movie {
  I_Url?: string;
  I?: string;
  T_Url?: string;
  T?: string;
  DATE?: string;
  'TITRE FILM'?: string;
  YEAR?: string;
  REALISATEUR?: string;
  ACTEURS?: string;
  DUREE?: string;
  GENRES?: string;
  PLOT?: string;
  REMARQUES?: string;
  STATUS?: string;
  IMDB?: string;
  RT?: string;
  NOTE?: string | number;
  _source?: 'watched' | 'watchlist';
  _sortTs?: number;
  [key: string]: any; // Kept for flexibility with sheet columns
}

interface TmdbResult {
  id: number;
  title: string;
  overview: string;
  release_date: string;
  poster_path?: string; // Changed from null to optional string
}

interface TmdbDetailResponse {
  title?: string;
  overview?: string;
  runtime?: number;
  genres?: { name: string }[];
  release_date?: string;
  poster_path?: string;
  imdb_id?: string;
  credits?: {
    crew: { job: string; name: string }[];
    cast: { name: string }[];
  };
  videos?: {
    results: { site: string; type: string; iso_639_1: string; key: string }[];
  };
}

interface MovieDetails {
  posterUrl?: string;
  title?: string;
  year?: string;
  director?: string;
  actors?: string;
  genres?: string;
  duration?: string;
  plot?: string;
  dateAdded?: string;
  status?: string;
  suite?: string | boolean;
  note?: string;
  remarques?: string;
  imdbLink?: string;
  trailerLink?: string;
  imdbScore?: string;
  rtScore?: string;
}

// --- Sheet contract ---------------------------------------------------------
// This app is meant to be distributed by copying the spreadsheet, so the sheet
// is owned and edited by the user. Nothing below assumes an exact tab name or
// an exact header spelling: names are matched on a normalised form (uppercase,
// no accents, collapsed whitespace) against a list of accepted aliases.

/** Tab names accepted for watched movies, most canonical first. */
const WATCHED_SHEET_ALIASES = ['READING LOG', 'FILMS', 'MOVIES', 'JOURNAL', 'VU'];

/** Tab names accepted for the watchlist, most canonical first. */
const WATCHLIST_SHEET_ALIASES = ['A VOIR', 'WATCHLIST', 'TO WATCH'];

/** Headers created when a missing tab has to be built from scratch. */
const DEFAULT_HEADERS = [
  'DATE', 'I', 'T', 'TITRE FILM', 'PLOT', 'DUREE', 'GENRES', 'REALISATEUR',
  'ACTEURS', 'YEAR', 'REMARQUES', 'STATUS', 'SUITE A VOIR (OU PREVUE)',
  'RT', 'IMDB', 'NOTE'
];

/**
 * Canonical field -> accepted header spellings (normalised).
 * A user who renames "REALISATEUR" to "Director" keeps a working app.
 */
const COLUMN_ALIASES: Record<string, string[]> = {
  'DATE': ['DATE', "DATE D'AJOUT", 'DATE AJOUT', 'DATE ADDED'],
  'I': ['I', 'AFFICHE', 'POSTER', 'IMAGE'],
  'T': ['T', 'TRAILER', 'BANDE ANNONCE', 'BANDE-ANNONCE'],
  'TITRE FILM': ['TITRE FILM', 'TITRE', 'TITLE', 'FILM', 'MOVIE'],
  'PLOT': ['PLOT', 'SYNOPSIS', 'RESUME', 'DESCRIPTION'],
  'DUREE': ['DUREE', 'DURATION', 'RUNTIME'],
  'GENRES': ['GENRES', 'GENRE'],
  'REALISATEUR': ['REALISATEUR', 'DIRECTOR', 'REAL'],
  'ACTEURS': ['ACTEURS', 'ACTORS', 'CAST', 'DISTRIBUTION'],
  'YEAR': ['YEAR', 'ANNEE', 'AN'],
  'REMARQUES': ['REMARQUES', 'REMARQUE', 'NOTES', 'COMMENTAIRES', 'COMMENTS'],
  'STATUS': ['STATUS', 'STATUT', 'ETAT'],
  'SUITE A VOIR (OU PREVUE)': ['SUITE A VOIR (OU PREVUE)', 'SUITE A VOIR', 'SUITE', 'SEQUEL'],
  'RT': ['RT', 'ROTTEN TOMATOES', 'TOMATO'],
  'IMDB': ['IMDB', 'IMDB SCORE', 'NOTE IMDB'],
  'NOTE': ['NOTE', 'MA NOTE', 'MY RATING', 'RATING', 'SCORE']
};

/** Canonical fields that make a row meaningless if they have nowhere to go. */
const REQUIRED_FIELDS = ['TITRE FILM'];

/**
 * Normalises a sheet or header name: uppercase, accents stripped, whitespace
 * collapsed. "Suite à voir  (ou prévue)" -> "SUITE A VOIR (OU PREVUE)".
 */
function normalizeName(value: any): string {
  return String(value === null || value === undefined ? '' : value)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Builds normalised header -> canonical field. First alias declared wins. */
function buildHeaderLookup(): Record<string, string> {
  const lookup: Record<string, string> = {};
  Object.keys(COLUMN_ALIASES).forEach(field => {
    COLUMN_ALIASES[field].forEach(alias => {
      const key = normalizeName(alias);
      if (!(key in lookup)) lookup[key] = field;
    });
  });
  return lookup;
}

/**
 * Finds a sheet whose name matches one of the given aliases (normalised).
 * Returns null rather than guessing.
 */
function findSheetByAliases(
  ss: GoogleAppsScript.Spreadsheet.Spreadsheet,
  aliases: string[]
): GoogleAppsScript.Spreadsheet.Sheet | null {
  const sheets = ss.getSheets();
  for (let i = 0; i < aliases.length; i++) {
    const target = normalizeName(aliases[i]);
    for (let j = 0; j < sheets.length; j++) {
      if (normalizeName(sheets[j].getName()) === target) return sheets[j];
    }
  }
  return null;
}

/**
 * Resolves the sheet holding watched movies. Falls back to the only sheet in
 * the workbook, otherwise fails loudly listing what it actually found — a
 * silent fallback to the wrong tab is worse than an error the user can act on.
 */
function resolveWatchedSheet(
  ss: GoogleAppsScript.Spreadsheet.Spreadsheet
): GoogleAppsScript.Spreadsheet.Sheet {
  const matched = findSheetByAliases(ss, WATCHED_SHEET_ALIASES);
  if (matched) return matched;

  const sheets = ss.getSheets();
  if (sheets.length === 1) return sheets[0];

  const names = sheets.map(s => `"${s.getName()}"`).join(', ');
  throw new Error(
    `Aucun onglet de films trouvé. Renommez votre onglet en "Reading Log" ` +
    `(ou "Films"). Onglets présents : ${names}.`
  );
}

/** Formats a Date as local YYYY-MM-DD (unambiguous across US/FR locales). */
function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Validates that a value is an http(s) URL, returning null otherwise. */
function safeHttpUrl(value: any): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

/** Builds a safe =HYPERLINK formula, or returns the plain label if URL is invalid. */
function buildHyperlinkFormula(url: string | undefined, label: string): string {
  const safe = safeHttpUrl(url);
  if (!safe) return label;
  return `=HYPERLINK("${safe.replace(/"/g, '%22')}","${label}")`;
}

/** Prevents Google Sheets from interpreting plain user text (e.g. "- great ending") as a formula. */
function sanitizeSheetText(value: any): string {
  const text = String(value === null || value === undefined ? '' : value);
  if (/^[\s]*[=+\-@\t\r]/.test(text)) {
    return `'${text}`;
  }
  return text;
}

/**
 * Parses a date cell. Real Date values and ISO YYYY-MM-DD strings are used
 * directly; legacy strings written by older versions of this app were en-US
 * (M/D/YYYY), so the first component is read as the month when <= 12 and as
 * the day otherwise.
 */
function parseSheetDate(value: any): Date | null {
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value;
  }
  if (typeof value !== 'string') return null;

  const raw = value.trim();
  if (!raw) return null;

  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const isoDate = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return isNaN(isoDate.getTime()) ? null : isoDate;
  }

  const parts = raw.split(/[\/.\-]/).map(Number);
  if (parts.length !== 3 || parts.some(n => isNaN(n))) return null;

  let year = parts[2];
  if (year < 100) year += 2000;
  const month = parts[0] <= 12 ? parts[0] : parts[1];
  const day = parts[0] <= 12 ? parts[1] : parts[0];

  const parsed = new Date(year, month - 1, day);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Extracts a URL from a cell, whichever way the user stored it:
 *   1. a =HYPERLINK("url","label") formula  (what addMovie writes)
 *   2. a rich-text link inserted with Ctrl+K in the Sheets UI
 *   3. a bare URL, or a formula pasted as plain text
 *
 * getValues() returns the *computed* value of a formula, so form 1 is only
 * visible through getFormulas() — reading values alone silently loses the link.
 */
function extractCellLink(
  formula: string,
  rich: GoogleAppsScript.Spreadsheet.RichTextValue | null,
  raw: any
): string | null {
  const fromFormula = /=\s*HYPERLINK\s*\(\s*"([^"]+)"/i;

  if (formula) {
    const match = formula.match(fromFormula);
    if (match) {
      const safe = safeHttpUrl(match[1]);
      if (safe) return safe;
    }
  }

  if (rich) {
    const direct = safeHttpUrl(rich.getLinkUrl());
    if (direct) return direct;
    const runs = rich.getRuns();
    for (let i = 0; i < runs.length; i++) {
      const runUrl = safeHttpUrl(runs[i].getLinkUrl());
      if (runUrl) return runUrl;
    }
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const direct = safeHttpUrl(trimmed);
    if (direct) return direct;
    const match = trimmed.match(fromFormula);
    if (match) {
      const safe = safeHttpUrl(match[1]);
      if (safe) return safe;
    }
  }

  return null;
}

// --- Entry points -----------------------------------------------------------

/**
 * @OnlyCurrentDoc
 * Adds the app menu when the spreadsheet is opened. This is what makes the
 * "copy the sheet and you're done" flow work: a bound script is copied with
 * the spreadsheet, so a copy gets this menu with no deployment step at all.
 */
function onOpen(): void {
  SpreadsheetApp.getUi()
    .createMenu('🎬 Movie Tracker')
    .addItem("Ouvrir l'application", 'showApp')
    .addSeparator()
    .addItem('Configurer les clés API', 'setupApiKeys')
    .addItem("Configurer l'accès IA (MCP)", 'setupAiAccess')
    .addItem('Migrer la feuille en français', 'migrateSheetToFrench')
    .addToUi();
}

/** Opens the app in a modal dialog over the spreadsheet. */
function showApp(): void {
  const html = HtmlService.createHtmlOutputFromFile('index')
    .setWidth(1000)
    .setHeight(720);
  SpreadsheetApp.getUi().showModalDialog(html, '🎬 Mon Suivi de Films');
}

/**
 * Prompts for the API keys and stores them in Script Properties. Script
 * Properties are NOT copied with the spreadsheet, so every copy needs this
 * once — doing it from a menu avoids sending users into the script editor.
 */
function setupApiKeys(): void {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();

  const currentTmdb = props.getProperty('TMDB_API_KEY');
  const tmdbPrompt = ui.prompt(
    'Configuration — Clé API TMDB (obligatoire)',
    'Créez une clé gratuite sur themoviedb.org (Paramètres > API), puis collez-la ici.\n\n' +
      (currentTmdb ? 'Une clé est déjà enregistrée. Laissez vide pour la conserver.' : 'Aucune clé enregistrée pour le moment.'),
    ui.ButtonSet.OK_CANCEL
  );
  if (tmdbPrompt.getSelectedButton() !== ui.Button.OK) return;

  const tmdbKey = tmdbPrompt.getResponseText().trim();
  if (tmdbKey) props.setProperty('TMDB_API_KEY', tmdbKey);

  const currentOmdb = props.getProperty('OMDB_API_KEY');
  const omdbPrompt = ui.prompt(
    'Configuration — Clé API OMDb (optionnelle)',
    'Uniquement pour les notes IMDb et Rotten Tomatoes. Clé gratuite sur omdbapi.com.\n\n' +
      (currentOmdb ? 'Une clé est déjà enregistrée. Laissez vide pour la conserver.' : 'Aucune clé enregistrée — les notes seront simplement absentes.'),
    ui.ButtonSet.OK_CANCEL
  );
  if (omdbPrompt.getSelectedButton() === ui.Button.OK) {
    const omdbKey = omdbPrompt.getResponseText().trim();
    if (omdbKey) props.setProperty('OMDB_API_KEY', omdbKey);
  }

  const hasTmdb = !!props.getProperty('TMDB_API_KEY');
  ui.alert(
    hasTmdb
      ? 'Configuration terminée ! Ouvrez l\'application via 🎬 Movie Tracker > Ouvrir l\'application.'
      : 'Aucune clé TMDB enregistrée : la recherche de films ne fonctionnera pas.'
  );
}

/**
 * @OnlyCurrentDoc
 * Serve the HTML interface for the Movie Tracker web app.
 * Because the Web App deployment accepts anonymous HTTP requests for the MCP
 * endpoint (doPost), doGet requires the same secret ?key=... token so the
 * standalone UI stays private to the owner. Opening via the Sheets menu
 * (showApp) does not go through doGet and needs no key.
 */
function doGet(e: GoogleAppsScript.Events.DoGet): GoogleAppsScript.HTML.HtmlOutput | GoogleAppsScript.Content.TextOutput {
  const providedKey = e && e.parameter && e.parameter.key ? String(e.parameter.key) : '';
  if (!isValidAiApiKey(providedKey)) {
    return ContentService
      .createTextOutput("Accès refusé. Ajoutez ?key=... (Menu Google Sheets : 🎬 Movie Tracker > Configurer l'accès IA).")
      .setMimeType(ContentService.MimeType.TEXT);
  }
  Logger.log("doGet authorized. Preparing to return HTML.");
  return HtmlService.createHtmlOutputFromFile('index')
      .setTitle('Movie Tracker Deluxe')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}


/**
 * Retrieves the TMDB API key securely from Script Properties.
 * @return {string} The TMDB API key.
 * @throws {Error} If the API key is not set in Script Properties.
 */
function getTmdbApiKey(): string {
  const apiKey = PropertiesService.getScriptProperties().getProperty('TMDB_API_KEY');
  if (!apiKey) {
    throw new Error("Clé API TMDB non configurée. Utilisez le menu '🎬 Movie Tracker > Configurer les clés API'.");
  }
  return apiKey;
}

/**
 * Retrieves the OMDb API key securely from Script Properties.
 */
function getOmdbApiKey(): string | null {
  const apiKey = PropertiesService.getScriptProperties().getProperty('OMDB_API_KEY');
  if (!apiKey) {
    Logger.log("Clé API OMDb non configurée.");
  }
  return apiKey;
}

/**
 * Reads all non-blank movie rows from a single sheet, normalising headers,
 * extracting cell links, and parsing dates.
 */
function readMoviesFromSheet(
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  headerLookup: Record<string, string>,
  source: 'watched' | 'watchlist',
  requireTitleColumn: boolean
): Movie[] {
  const dataRange = sheet.getDataRange();
  const values = dataRange.getValues();
  if (values.length < 2) return [];

  // Formulas and rich text are read alongside values so links survive
  // whichever way the user stored them (see extractCellLink).
  const formulas = dataRange.getFormulas();
  const richText = dataRange.getRichTextValues();

  const headers = values[0].map((header: any) => String(header).trim());
  const titleIndex = headers.findIndex(h => headerLookup[normalizeName(h)] === 'TITRE FILM');

  if (titleIndex === -1) {
    if (!requireTitleColumn) return [];
    throw new Error(
      `Aucune colonne de titre trouvée dans l'onglet "${sheet.getName()}". ` +
      `Attendu : "TITRE FILM" (ou "Titre", "Title"). ` +
      `En-têtes présents : ${headers.filter(h => h).map(h => `"${h}"`).join(', ')}.`
    );
  }

  const movies: Movie[] = [];

  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const movie: Movie = {};
    let sortTs = 0;

    for (let c = 0; c < headers.length; c++) {
      const header = headers[c];
      if (!header) continue;

      const cellValue = row[c];
      const canonical = headerLookup[normalizeName(header)];

      const link = extractCellLink(
        formulas[r] ? formulas[r][c] : '',
        richText[r] ? richText[r][c] : null,
        cellValue
      );
      if (link) movie[header + '_Url'] = link;

      if (canonical === 'DATE') {
        const parsed = parseSheetDate(cellValue);
        if (parsed) {
          sortTs = parsed.getTime();
          movie[header] = formatIsoDate(parsed);
        } else {
          movie[header] = cellValue;
        }
      } else if (cellValue instanceof Date) {
        movie[header] = formatIsoDate(cellValue);
      } else {
        movie[header] = cellValue;
      }

      // Expose the value under its canonical name too, so a renamed column
      // still reaches the frontend (which reads TITRE FILM, YEAR, ...).
      if (canonical && canonical !== header && !(canonical in movie)) {
        movie[canonical] = movie[header];
        if (link) movie[canonical + '_Url'] = link;
      }
    }

    const title = String(row[titleIndex] === null || row[titleIndex] === undefined ? '' : row[titleIndex]).trim();
    if (!title) continue; // Skip blank rows rather than inventing a title.

    movie['TITRE FILM'] = title;
    movie._source = source;
    if (source === 'watchlist') {
      movie.STATUS = 'À voir';
    }
    movie._sortTs = sortTs;
    movies.push(movie);
  }

  return movies;
}

/**
 * Deletes any matching row(s) from the watchlist ("A VOIR") sheet when a movie
 * is logged as seen. Matches on normalised title, and also checks year when
 * both rows carry a year so remakes aren't removed by mistake.
 */
function removeMovieFromWatchlist(
  ss: GoogleAppsScript.Spreadsheet.Spreadsheet,
  targetSheet: GoogleAppsScript.Spreadsheet.Sheet,
  title: string,
  year: string
): { removed: number; sheetName: string } {
  const watchlistSheet = findSheetByAliases(ss, WATCHLIST_SHEET_ALIASES);
  if (!watchlistSheet || watchlistSheet.getSheetId() === targetSheet.getSheetId()) {
    return { removed: 0, sheetName: '' };
  }

  const values = watchlistSheet.getDataRange().getValues();
  if (values.length < 2) return { removed: 0, sheetName: watchlistSheet.getName() };

  const headerLookup = buildHeaderLookup();
  const headers = values[0].map((h: any) => String(h).trim());
  const titleIndex = headers.findIndex(h => headerLookup[normalizeName(h)] === 'TITRE FILM');
  if (titleIndex === -1) return { removed: 0, sheetName: watchlistSheet.getName() };

  const yearIndex = headers.findIndex(h => headerLookup[normalizeName(h)] === 'YEAR');
  const targetTitle = normalizeName(title);
  const targetYear = String(year || '').trim();
  if (!targetTitle) return { removed: 0, sheetName: watchlistSheet.getName() };

  let removed = 0;
  // Iterate bottom-up so deleting a row does not shift earlier indices.
  for (let r = values.length - 1; r >= 1; r--) {
    const rowTitle = normalizeName(values[r][titleIndex]);
    if (rowTitle !== targetTitle) continue;

    if (yearIndex !== -1 && targetYear) {
      const rowYear = String(values[r][yearIndex] === null || values[r][yearIndex] === undefined ? '' : values[r][yearIndex]).trim();
      if (rowYear && rowYear !== targetYear) continue;
    }

    watchlistSheet.deleteRow(r + 1);
    removed++;
  }

  return { removed, sheetName: watchlistSheet.getName() };
}

/**
 * Fetches movie data from both the watched sheet and the optional "A VOIR" watchlist sheet.
 * @return {Array<Object>} An array of movie objects.
 */
function getMovies(): Movie[] {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const watchedSheet = resolveWatchedSheet(ss);
    const headerLookup = buildHeaderLookup();

    const movies = readMoviesFromSheet(watchedSheet, headerLookup, 'watched', true);

    const watchlistSheet = findSheetByAliases(ss, WATCHLIST_SHEET_ALIASES);
    if (watchlistSheet && watchlistSheet.getSheetId() !== watchedSheet.getSheetId()) {
      const watchlistMovies = readMoviesFromSheet(watchlistSheet, headerLookup, 'watchlist', false);
      movies.push(...watchlistMovies);
    }

    // Sort by date descending; undated rows sink to the bottom.
    movies.sort((a, b) => (b._sortTs || 0) - (a._sortTs || 0));

    return movies;
  } catch (error: any) {
    Logger.log("Error in getMovies: " + error);
    throw new Error(error.message);
  }
}


/**
 * Searches for movies on TMDB.
 * @param {string} query The search term.
 * @return {Array<Object>} A list of movie results with basic info.
 */
function searchTmdb(query: string): any[] {
  if (!query || query.trim().length < 2) {
    return [];
  }
  try {
    const apiKey = getTmdbApiKey();
    const url = `https://api.themoviedb.org/3/search/movie?api_key=${apiKey}&query=${encodeURIComponent(query)}&language=fr-FR&include_adult=false`;
    const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const json = JSON.parse(response.getContentText());

    if (response.getResponseCode() !== 200 || !json.results) {
       Logger.log("TMDB Search Error: " + response.getContentText());
       throw new Error("Erreur de l'API TMDB lors de la recherche.");
    }

    return json.results.map((movie: TmdbResult) => ({
      id: movie.id,
      title: movie.title,
      year: movie.release_date ? movie.release_date.substring(0, 4) : 'N/A',
      poster_path: movie.poster_path ? `https://image.tmdb.org/t/p/w200${movie.poster_path}` : undefined,
      overview: movie.overview
    }));
  } catch (error: any) {
    Logger.log("Error in searchTmdb: " + error);
    throw new Error("Erreur lors de la recherche TMDB: " + error.message);
  }
}

/**
 * Fetches detailed movie information from TMDB by ID.
 * @param {number} tmdbId The TMDB movie ID.
 * @return {Object} Detailed movie information.
 */
function getTmdbDetails(tmdbId: number): MovieDetails {
  let tmdbData: TmdbDetailResponse = {};
  let omdbData: any = {};

  // --- Step 1: Fetch from TMDB ---
  try {
    const apiKey = getTmdbApiKey();
    const url = `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${apiKey}&language=fr-FR&append_to_response=credits,videos&include_video_language=fr,en,null`;
    const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const json = JSON.parse(response.getContentText());

    if (response.getResponseCode() !== 200) {
      Logger.log("TMDB Details Error: " + response.getContentText());
      throw new Error("Erreur de l'API TMDB lors de la récupération des détails.");
    }
    tmdbData = json;

  } catch (error: any) {
    Logger.log("Error fetching TMDB details: " + error);
    throw new Error("Erreur lors de la récupération des détails TMDB: " + error.message);
  }

  // --- Extract essential data from TMDB ---
  const title = tmdbData.title || 'Titre inconnu';
  const plot = tmdbData.overview || '';
  const durationMinutes = tmdbData.runtime || 0;
  const duration = durationMinutes > 0 ? `${Math.floor(durationMinutes / 60)}h ${durationMinutes % 60}min` : '';
  const genres = tmdbData.genres ? tmdbData.genres.map((g) => g.name).join(', ') : '';
  const year = tmdbData.release_date ? tmdbData.release_date.substring(0, 4) : '';
  const posterPath = tmdbData.poster_path ? `https://image.tmdb.org/t/p/w500${tmdbData.poster_path}` : null;
  const imdbId = tmdbData.imdb_id || null;

  let director = '';
  if (tmdbData.credits && tmdbData.credits.crew) {
    const directorObj = tmdbData.credits.crew.find((person) => person.job === 'Director');
    if (directorObj) director = directorObj.name;
  }

  let actors = '';
  if (tmdbData.credits && tmdbData.credits.cast) {
    actors = tmdbData.credits.cast.slice(0, 3).map((actor) => actor.name).join(', ');
  }

  // Find YouTube Trailer Link from TMDB videos (prefer French, fallback to English, then any)
  let trailerLink = null;
  if (tmdbData.videos && tmdbData.videos.results && tmdbData.videos.results.length > 0) {
    const youtubeTrailer = tmdbData.videos.results.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.iso_639_1 === 'fr')
                        || tmdbData.videos.results.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.iso_639_1 === 'en')
                        || tmdbData.videos.results.find((v) => v.site === 'YouTube' && v.type === 'Trailer');

    if (youtubeTrailer) {
      trailerLink = `https://www.youtube.com/watch?v=${youtubeTrailer.key}`;
    }
  }

  // --- Step 2: Fetch Ratings from OMDb using IMDb ID ---
  let omdbImdbScore = '';
  let omdbRtScore = '';
  const omdbApiKey = getOmdbApiKey();

  if (imdbId && omdbApiKey) {
    try {
      const omdbUrl = `https://www.omdbapi.com/?apikey=${encodeURIComponent(omdbApiKey)}&i=${encodeURIComponent(imdbId)}`;
      const omdbResponse = UrlFetchApp.fetch(omdbUrl, { muteHttpExceptions: true });
      const omdbJson = JSON.parse(omdbResponse.getContentText());

      if (omdbResponse.getResponseCode() === 200 && omdbJson.Response === "True") {
        omdbData = omdbJson;
        omdbImdbScore = omdbData.imdbRating && omdbData.imdbRating !== "N/A" ? omdbData.imdbRating : '';

        // Find Rotten Tomatoes score
        if (omdbData.Ratings && Array.isArray(omdbData.Ratings)) {
          const rtRating = omdbData.Ratings.find((r: any) => r.Source === "Rotten Tomatoes");
          if (rtRating && rtRating.Value && rtRating.Value !== "N/A") {
            omdbRtScore = rtRating.Value.replace('%', ''); // Store only the number
          }
        }
        Logger.log(`OMDb Ratings Found: IMDb=${omdbImdbScore}, RT=${omdbRtScore}`);
      } else {
         Logger.log(`OMDb API Response Error for ${imdbId}: ${omdbResponse.getContentText()}`);
      }
    } catch (error) {
      Logger.log(`Error fetching OMDb data for ${imdbId}: ${error}`);
    }
  }

  return {
    title,
    plot,
    duration,
    genres,
    director,
    actors,
    year,
    posterUrl: posterPath || undefined,
    imdbLink: imdbId ? `https://www.imdb.com/title/${imdbId}/` : undefined,
    trailerLink: trailerLink || undefined,
    imdbScore: omdbImdbScore,
    rtScore: omdbRtScore,
    // Default values for modal
    dateAdded: formatIsoDate(new Date()),
    status: 'Vu', // Default 'Watched'
    suite: 'FALSE',
    remarques: '',
    note: ''
  };
}

/**
 * Adds a new movie row to the Google Sheet based on TMDB details.
 * @param {Object} movieData The detailed movie data object gathered FROM THE MODAL.
 * @return {string} Success message.
 */
function addMovie(movieData: MovieDetails): string {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // Route "À voir" to the watchlist tab, everything else to the main log.
    const statusRaw = normalizeName(movieData && movieData.status ? movieData.status : 'Vu');
    const wantsWatchlist = ['A VOIR', 'A-VOIR', 'AVOIR', 'TO WATCH'].indexOf(statusRaw) !== -1;
    const isSeen = ['VU', 'WATCHED', 'SEEN'].indexOf(statusRaw) !== -1;

    const aliases = wantsWatchlist ? WATCHLIST_SHEET_ALIASES : WATCHED_SHEET_ALIASES;
    let sheet = findSheetByAliases(ss, aliases);

    if (!sheet && !wantsWatchlist) {
      // Main log missing: fall back to the single-sheet case or fail loudly.
      sheet = resolveWatchedSheet(ss);
    }

    if (!sheet) {
      // Watchlist tab does not exist yet: create it, mirroring the main log's
      // headers when we can so both tabs stay structurally identical.
      const sourceSheet = findSheetByAliases(ss, WATCHED_SHEET_ALIASES);
      sheet = ss.insertSheet(WATCHLIST_SHEET_ALIASES[0]);
      const headersToWrite = sourceSheet && sourceSheet.getLastColumn() > 0
        ? sourceSheet.getRange(1, 1, 1, sourceSheet.getLastColumn()).getValues()[0]
        : DEFAULT_HEADERS;
      sheet.getRange(1, 1, 1, headersToWrite.length).setValues([headersToWrite]);
    }

    const lastColumn = sheet.getLastColumn();
    if (lastColumn === 0) {
      sheet.getRange(1, 1, 1, DEFAULT_HEADERS.length).setValues([DEFAULT_HEADERS]);
    }

    const headers = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];

    const rawNote = movieData.note !== undefined && movieData.note !== null
      ? String(movieData.note).trim().replace(',', '.')
      : '';
    let parsedNote: number | '' = '';
    if (rawNote !== '') {
      const n = parseFloat(rawNote);
      if (isNaN(n) || n < 0 || n > 20) {
        throw new Error('La note doit être un nombre compris entre 0 et 20.');
      }
      parsedNote = n;
    }

    const valueMap: Record<string, () => string | number | Date> = {
      'DATE': () => {
        const parsed = parseSheetDate(movieData.dateAdded) || new Date();
        return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
      },
      'I': () => buildHyperlinkFormula(movieData.posterUrl, 'I'),
      'T': () => buildHyperlinkFormula(movieData.trailerLink || movieData.imdbLink, 'T'),
      'TITRE FILM': () => sanitizeSheetText(movieData.title || ''),
      'PLOT': () => sanitizeSheetText(movieData.plot || ''),
      'DUREE': () => sanitizeSheetText(movieData.duration || ''),
      'GENRES': () => sanitizeSheetText(movieData.genres || ''),
      'REALISATEUR': () => sanitizeSheetText(movieData.director || ''),
      'ACTEURS': () => sanitizeSheetText(movieData.actors || ''),
      'YEAR': () => sanitizeSheetText(movieData.year || ''),
      'REMARQUES': () => sanitizeSheetText(movieData.remarques || ''),
      'STATUS': () => sanitizeSheetText(movieData.status || 'Vu'),
      'SUITE A VOIR (OU PREVUE)': () => movieData.suite ? String(movieData.suite).toUpperCase() : 'FALSE',
      'RT': () => sanitizeSheetText(movieData.rtScore || ''),
      'IMDB': () => sanitizeSheetText(movieData.imdbScore || ''),
      'NOTE': () => parsedNote
    };

    const headerLookup = buildHeaderLookup();
    const placed: string[] = [];

    const newRow = headers.map((header: any) => {
      const canonical = headerLookup[normalizeName(header)];
      if (!canonical) return ''; // Column we know nothing about: leave it alone.
      const mapper = valueMap[canonical];
      if (!mapper) return '';
      placed.push(canonical);
      return mapper();
    });

    // A row with nowhere to put the title is not worth writing.
    const missingRequired = REQUIRED_FIELDS.filter(field => placed.indexOf(field) === -1);
    if (missingRequired.length > 0) {
      const present = headers.filter((h: any) => String(h).trim()).map((h: any) => `"${h}"`).join(', ');
      throw new Error(
        `Colonne(s) obligatoire(s) introuvable(s) dans "${sheet.getName()}" : ` +
        `${missingRequired.join(', ')}. En-têtes présents : ${present}.`
      );
    }

    sheet.appendRow(newRow);

    let removedNotice = '';
    if (!wantsWatchlist && isSeen) {
      const removal = removeMovieFromWatchlist(ss, sheet, movieData.title || '', movieData.year || '');
      if (removal.removed > 0) {
        removedNotice = ` — retiré de '${removal.sheetName}'`;
      }
    }

    SpreadsheetApp.flush();

    // Report silently-dropped data instead of pretending everything was saved.
    const dropped = Object.keys(valueMap).filter(field => placed.indexOf(field) === -1);
    const warning = dropped.length > 0
      ? ` (colonnes absentes, données non enregistrées : ${dropped.join(', ')})`
      : '';

    return `"${movieData.title}" ajouté avec succès à '${sheet.getName()}'${removedNotice} !${warning}`;

  } catch (error: any) {
     throw new Error("Impossible d'ajouter le film à la feuille: " + error.message);
  }
}

// --- One-time French migration ----------------------------------------------

interface TmdbSearchCandidate {
  id: number;
  title?: string;
  original_title?: string;
  release_date?: string;
}

interface FrenchMigrationState {
  sheetIndex: number;
  nextRow: number; // 1-based row number in sheet (>= 2)
  updated: number;
  skipped: number;
}

const FR_MIGRATION_STATE_KEY = 'FR_MIGRATION_STATE';
const FR_MIGRATION_REPORT_SHEET = 'Rapport Migration FR';
const FR_MIGRATION_MAX_MS = 260000; // 4m20s safety margin under Apps Script's 6m limit

function fetchTmdbJsonWithRetry(url: string): any | null {
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const code = response.getResponseCode();
    if (code === 200) {
      return JSON.parse(response.getContentText());
    }
    if (code === 429 && attempt === 0) {
      Utilities.sleep(1500);
      continue;
    }
    Logger.log(`TMDB migration HTTP ${code}: ${response.getContentText()}`);
    return null;
  }
  return null;
}

function pickBestTmdbMatch(
  results: TmdbSearchCandidate[],
  rawTitle: string,
  rawYear: string
): TmdbSearchCandidate | null {
  if (!results || results.length === 0) return null;

  const targetTitle = normalizeName(rawTitle);
  const yearMatch = String(rawYear || '').match(/(\d{4})/);
  const targetYear = yearMatch ? Number(yearMatch[1]) : null;

  const candidateYear = (r: TmdbSearchCandidate): number | null => {
    const m = String(r.release_date || '').match(/^(\d{4})/);
    return m ? Number(m[1]) : null;
  };

  const titleMatches = (r: TmdbSearchCandidate): boolean =>
    normalizeName(r.title || '') === targetTitle ||
    normalizeName(r.original_title || '') === targetTitle;

  if (targetYear !== null) {
    const exactTitleAndYear = results.find(r => titleMatches(r) && candidateYear(r) === targetYear);
    if (exactTitleAndYear) return exactTitleAndYear;

    const exactTitleNearYear = results.find(r => {
      const y = candidateYear(r);
      return titleMatches(r) && y !== null && Math.abs(y - targetYear) <= 1;
    });
    if (exactTitleNearYear) return exactTitleNearYear;

    const exactYear = results.find(r => candidateYear(r) === targetYear);
    if (exactYear) return exactYear;

    const nearYear = results.find(r => {
      const y = candidateYear(r);
      return y !== null && Math.abs(y - targetYear) <= 1;
    });
    if (nearYear) return nearYear;

    return null;
  }

  const exactTitle = results.find(r => titleMatches(r));
  if (exactTitle) return exactTitle;

  return results.length === 1 ? results[0] : null;
}

function findTmdbIdForRow(
  apiKey: string,
  title: string,
  year: string,
  trailerOrImdbLink: string | null
): number | null {
  if (trailerOrImdbLink) {
    const imdbMatch = trailerOrImdbLink.match(/imdb\.com\/title\/(tt\d+)/i);
    if (imdbMatch) {
      const findUrl =
        `https://api.themoviedb.org/3/find/${encodeURIComponent(imdbMatch[1])}` +
        `?api_key=${encodeURIComponent(apiKey)}&external_source=imdb_id&language=fr-FR`;
      const found = fetchTmdbJsonWithRetry(findUrl);
      if (found && Array.isArray(found.movie_results) && found.movie_results.length > 0) {
        return found.movie_results[0].id;
      }
    }
  }

  const yearMatch = String(year || '').match(/(\d{4})/);
  const yearParam = yearMatch ? `&year=${yearMatch[1]}` : '';
  const baseSearchUrl =
    `https://api.themoviedb.org/3/search/movie?api_key=${encodeURIComponent(apiKey)}` +
    `&query=${encodeURIComponent(title)}&language=fr-FR&include_adult=false`;

  const primary = fetchTmdbJsonWithRetry(baseSearchUrl + yearParam);
  const primaryPick = primary && Array.isArray(primary.results)
    ? pickBestTmdbMatch(primary.results, title, year)
    : null;
  if (primaryPick) return primaryPick.id;

  // Release years occasionally differ by ±1 between US and FR theatrical dates.
  if (yearParam) {
    const fallback = fetchTmdbJsonWithRetry(baseSearchUrl);
    const fallbackPick = fallback && Array.isArray(fallback.results)
      ? pickBestTmdbMatch(fallback.results, title, year)
      : null;
    if (fallbackPick) return fallbackPick.id;
  }

  return null;
}

function appendMigrationSkippedRows(
  ss: GoogleAppsScript.Spreadsheet.Spreadsheet,
  rows: (string | number)[][]
): void {
  if (rows.length === 0) return;
  let reportSheet = ss.getSheetByName(FR_MIGRATION_REPORT_SHEET);
  if (!reportSheet) {
    reportSheet = ss.insertSheet(FR_MIGRATION_REPORT_SHEET);
    reportSheet.getRange(1, 1, 1, 5).setValues([['Onglet', 'Ligne', 'Titre original', 'Année', 'Raison']]);
  }
  const startRow = reportSheet.getLastRow() + 1;
  reportSheet.getRange(startRow, 1, rows.length, 5).setValues(rows);
}

/**
 * Translates existing movie rows (TITRE FILM, PLOT, GENRES) in both the watched
 * sheet and the optional A VOIR sheet to French via TMDB, creating EN backups
 * first and supporting automatic pause/resume within Apps Script's 6-minute cap.
 */
function migrateSheetToFrench(): void {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();

  const savedRaw = props.getProperty(FR_MIGRATION_STATE_KEY);
  const resuming = !!savedRaw;

  const confirm = ui.alert(
    resuming ? 'Reprendre la migration en français' : 'Migrer la feuille en français',
    resuming
      ? 'Une migration précédente a été mise en pause avant la limite de temps Google.\n\n' +
        'Voulez-vous reprendre exactement là où elle s\'est arrêtée ?'
      : 'Cette action va :\n' +
        '1. Créer des onglets de sauvegarde "(Backup EN)" avant toute modification.\n' +
        '2. Traduire TITRE FILM, PLOT et GENRES en français via TMDB (pour Reading Log et A VOIR).\n' +
        '3. Convertir les anciennes dates texte en vraies dates Google Sheets.\n' +
        '4. Conserver intactes vos notes, remarques, statuts, affiches et bandes-annonces.\n\n' +
        'Continuer ?',
    ui.ButtonSet.YES_NO
  );
  if (confirm !== ui.Button.YES) return;

  let apiKey: string;
  try {
    apiKey = getTmdbApiKey();
  } catch (err: any) {
    ui.alert('Clé API manquante', err.message, ui.ButtonSet.OK);
    return;
  }

  const watchedSheet = resolveWatchedSheet(ss);
  const targetSheets: GoogleAppsScript.Spreadsheet.Sheet[] = [watchedSheet];
  const watchlistSheet = findSheetByAliases(ss, WATCHLIST_SHEET_ALIASES);
  if (watchlistSheet && watchlistSheet.getSheetId() !== watchedSheet.getSheetId()) {
    targetSheets.push(watchlistSheet);
  }

  // Clear any previous report tab when starting a fresh migration.
  if (!resuming) {
    const oldReport = ss.getSheetByName(FR_MIGRATION_REPORT_SHEET);
    if (oldReport) ss.deleteSheet(oldReport);
  }

  // Create backups once (never overwrite an existing backup when resuming).
  const backupNames: string[] = [];
  targetSheets.forEach(sheet => {
    const backupName = `${sheet.getName()} (Backup EN)`;
    backupNames.push(backupName);
    if (!ss.getSheetByName(backupName)) {
      const backup = sheet.copyTo(ss);
      backup.setName(backupName);
    }
  });

  const state: FrenchMigrationState = savedRaw
    ? JSON.parse(savedRaw)
    : { sheetIndex: 0, nextRow: 2, updated: 0, skipped: 0 };

  const headerLookup = buildHeaderLookup();
  const startTime = Date.now();
  const skippedBatch: (string | number)[][] = [];

  for (let sIdx = state.sheetIndex; sIdx < targetSheets.length; sIdx++) {
    const sheet = targetSheets[sIdx];
    const dataRange = sheet.getDataRange();
    const values = dataRange.getValues();
    if (values.length < 2) {
      state.nextRow = 2;
      continue;
    }

    const formulas = dataRange.getFormulas();
    const richText = dataRange.getRichTextValues();
    const headers = values[0].map((h: any) => String(h).trim());

    const findCol = (canonical: string): number =>
      headers.findIndex(h => headerLookup[normalizeName(h)] === canonical);

    const titleIdx = findCol('TITRE FILM');
    if (titleIdx === -1) {
      state.nextRow = 2;
      continue;
    }

    const plotIdx = findCol('PLOT');
    const genresIdx = findCol('GENRES');
    const yearIdx = findCol('YEAR');
    const trailerIdx = findCol('T');
    const dateIdx = findCol('DATE');

    const startRowIdx = sIdx === state.sheetIndex ? Math.max(1, state.nextRow - 1) : 1;

    for (let r = startRowIdx; r < values.length; r++) {
      if (Date.now() - startTime > FR_MIGRATION_MAX_MS) {
        appendMigrationSkippedRows(ss, skippedBatch);
        props.setProperty(
          FR_MIGRATION_STATE_KEY,
          JSON.stringify({
            sheetIndex: sIdx,
            nextRow: r + 1,
            updated: state.updated,
            skipped: state.skipped,
          })
        );
        SpreadsheetApp.flush();
        ui.alert(
          'Migration en pause (limite de temps)',
          `${state.updated} film(s) déjà traduits, ${state.skipped} ignoré(s).\n\n` +
          `Relancez simplement "🎬 Movie Tracker > Migrer la feuille en français" pour continuer à partir de la ligne ${r + 1} de "${sheet.getName()}".`,
          ui.ButtonSet.OK
        );
        return;
      }

      const row = values[r];
      const rowNum = r + 1;
      const rawTitle = String(row[titleIdx] === null || row[titleIdx] === undefined ? '' : row[titleIdx]).trim();
      if (!rawTitle) continue;

      // Convert legacy text date strings into true Date cells.
      if (dateIdx !== -1 && typeof row[dateIdx] === 'string' && row[dateIdx].trim()) {
        const parsedDate = parseSheetDate(row[dateIdx]);
        if (parsedDate) {
          sheet
            .getRange(rowNum, dateIdx + 1)
            .setValue(new Date(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate()));
        }
      }

      const rawYear = yearIdx !== -1 && row[yearIdx] !== null && row[yearIdx] !== undefined
        ? String(row[yearIdx]).trim()
        : '';

      const trailerLink = trailerIdx !== -1
        ? extractCellLink(
            formulas[r] ? formulas[r][trailerIdx] : '',
            richText[r] ? richText[r][trailerIdx] : null,
            row[trailerIdx]
          )
        : null;

      const tmdbId = findTmdbIdForRow(apiKey, rawTitle, rawYear, trailerLink);
      if (!tmdbId) {
        state.skipped++;
        skippedBatch.push([sheet.getName(), rowNum, rawTitle, rawYear, 'Aucun film TMDB correspondant trouvé']);
        continue;
      }

      const detailsUrl = `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${encodeURIComponent(apiKey)}&language=fr-FR`;
      const details: TmdbDetailResponse | null = fetchTmdbJsonWithRetry(detailsUrl);
      if (!details) {
        state.skipped++;
        skippedBatch.push([sheet.getName(), rowNum, rawTitle, rawYear, `Erreur API TMDB (id=${tmdbId})`]);
        continue;
      }

      if (details.title && details.title.trim()) {
        sheet.getRange(rowNum, titleIdx + 1).setValue(sanitizeSheetText(details.title.trim()));
      }
      if (plotIdx !== -1 && details.overview && details.overview.trim()) {
        sheet.getRange(rowNum, plotIdx + 1).setValue(sanitizeSheetText(details.overview.trim()));
      }
      if (genresIdx !== -1 && Array.isArray(details.genres) && details.genres.length > 0) {
        const frGenres = details.genres.map(g => g.name).filter(Boolean).join(', ');
        if (frGenres) {
          sheet.getRange(rowNum, genresIdx + 1).setValue(sanitizeSheetText(frGenres));
        }
      }

      state.updated++;
      Utilities.sleep(60);
    }

    state.nextRow = 2;
  }

  props.deleteProperty(FR_MIGRATION_STATE_KEY);
  appendMigrationSkippedRows(ss, skippedBatch);
  SpreadsheetApp.flush();

  const skippedNote = state.skipped > 0
    ? `\n• ${state.skipped} ligne(s) ignorée(s) — voir l'onglet "${FR_MIGRATION_REPORT_SHEET}".`
    : '\n• Aucune ligne ignorée.';

  ui.alert(
    'Migration en français terminée !',
    `• ${state.updated} film(s) traduits en français.` +
    skippedNote +
    `\n• Sauvegardes conservées : ${backupNames.join(', ')}.\n\n` +
    `Astuce : vous pouvez aussi passer Google Sheets en français via Fichier > Paramètres > Paramètres régionaux > France pour afficher les dates en JJ/MM/AAAA.`,
    ui.ButtonSet.OK
  );
}

// --- AI / MCP Endpoint (Pure Apps Script) -----------------------------------

const AI_API_KEY_PROP = 'AI_API_KEY';
const MCP_SUPPORTED_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

function isValidAiApiKey(provided: string): boolean {
  const expected = PropertiesService.getScriptProperties().getProperty(AI_API_KEY_PROP);
  if (!expected || !provided) return false;
  const a = expected.trim();
  const b = provided.trim();
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Menu helper: generates (or displays / rotates) the secret key used by
 * Gemini / ChatGPT (MCP) and the standalone Web App URL.
 */
function setupAiAccess(): void {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty(AI_API_KEY_PROP);

  if (!key) {
    key = Utilities.getUuid().replace(/-/g, '');
    props.setProperty(AI_API_KEY_PROP, key);
  } else {
    const choice = ui.alert(
      "Accès IA (MCP) déjà configuré",
      "Une clé secrète existe déjà.\n\n" +
      "Cliquez sur NON pour afficher la clé actuelle sans la changer, ou OUI pour en générer une nouvelle (l'ancienne cessera de fonctionner).",
      ui.ButtonSet.YES_NO
    );
    if (choice === ui.Button.YES) {
      key = Utilities.getUuid().replace(/-/g, '');
      props.setProperty(AI_API_KEY_PROP, key);
    }
  }

  let baseUrl = '';
  try {
    baseUrl = (ScriptApp.getService().getUrl() || '').replace(/\/dev$/, '/exec');
  } catch (_err) {
    baseUrl = '';
  }

  const fullUrl = baseUrl
    ? `${baseUrl}?key=${key}`
    : `https://script.google.com/macros/s/<VOTRE_DEPLOYMENT_ID>/exec?key=${key}`;

  ui.alert(
    "URL MCP & Web App privée",
    "Utilisez cette URL dans Gemini (Connected Apps > MCP) ou ChatGPT (Custom MCP Server), ainsi que pour ouvrir l'app Web :\n\n" +
    fullUrl +
    "\n\nClé seule : " + key +
    "\n\n⚠️ Gardez cette URL privée : elle permet de lire vos films et d'ajouter des films à 'A VOIR'.",
    ui.ButtonSet.OK
  );
}

function jsonTextOutput(payload: any): GoogleAppsScript.Content.TextOutput {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function mcpListMoviesTool(args: any): any {
  const allMovies = getMovies();
  const statusFilter = args && args.status ? String(args.status).trim().toLowerCase() : 'all';
  const queryNorm = args && args.query ? normalizeName(args.query) : '';
  const rawLimit = args && typeof args.limit === 'number' ? args.limit : 200;
  const limit = Math.max(1, Math.min(500, Math.floor(rawLimit)));

  const counts = { vu: 0, a_voir: 0, abandonne: 0 };
  const classify = (m: Movie): 'vu' | 'a_voir' | 'abandonne' | 'other' => {
    if (m._source === 'watchlist') return 'a_voir';
    const s = normalizeName(m.STATUS || '');
    if (s === 'VU' || s === 'WATCHED' || s === 'SEEN') return 'vu';
    if (s === 'A VOIR' || s === 'A-VOIR' || s === 'AVOIR' || s === 'TO WATCH') return 'a_voir';
    if (s === 'ABANDONNE') return 'abandonne';
    return 'other';
  };

  allMovies.forEach(m => {
    const k = classify(m);
    if (k === 'vu' || k === 'a_voir' || k === 'abandonne') counts[k]++;
  });

  const filtered = allMovies.filter(m => {
    if (statusFilter !== 'all' && classify(m) !== statusFilter) return false;
    if (!queryNorm) return true;
    const haystack = normalizeName([
      m['TITRE FILM'],
      m.REALISATEUR,
      m.ACTEURS,
      m.GENRES,
      m.YEAR,
      m.REMARQUES
    ].join(' '));
    return haystack.indexOf(queryNorm) !== -1;
  });

  const slice = filtered.slice(0, limit).map(m => {
    const item: Record<string, any> = {
      title: m['TITRE FILM'] || '',
      year: m.YEAR ? String(m.YEAR) : '',
      director: m.REALISATEUR ? String(m.REALISATEUR) : '',
      genres: m.GENRES ? String(m.GENRES) : '',
      status: m._source === 'watchlist' ? 'À voir' : String(m.STATUS || ''),
      source: m._source || 'watched',
    };
    if (m.NOTE !== undefined && m.NOTE !== null && String(m.NOTE).trim() !== '') {
      item.myNote = m.NOTE;
    }
    if (m.IMDB && String(m.IMDB).trim() && String(m.IMDB) !== 'N/A') {
      item.imdb = String(m.IMDB);
    }
    if (m.RT && String(m.RT).trim() && String(m.RT) !== 'N/A') {
      item.rt = String(m.RT);
    }
    if (m.REMARQUES && String(m.REMARQUES).trim()) {
      item.remarques = String(m.REMARQUES).trim();
    }
    if (m.DATE) item.date = String(m.DATE);
    return item;
  });

  return {
    total: allMovies.length,
    matched: filtered.length,
    returned: slice.length,
    counts,
    movies: slice,
  };
}

function mcpSearchTmdbTool(args: any): any {
  const query = args && args.query ? String(args.query).trim() : '';
  if (query.length < 2) {
    throw new Error('Le paramètre "query" doit contenir au moins 2 caractères.');
  }
  const apiKey = getTmdbApiKey();
  const yearMatch = args && args.year ? String(args.year).match(/(\d{4})/) : null;
  const yearParam = yearMatch ? `&year=${yearMatch[1]}` : '';
  const url =
    `https://api.themoviedb.org/3/search/movie?api_key=${encodeURIComponent(apiKey)}` +
    `&query=${encodeURIComponent(query)}&language=fr-FR&include_adult=false${yearParam}`;
  const json = fetchTmdbJsonWithRetry(url);
  if (!json || !Array.isArray(json.results)) {
    throw new Error("Erreur lors de la recherche TMDB.");
  }

  return {
    results: json.results.slice(0, 5).map((r: any) => ({
      tmdb_id: r.id,
      title: r.title,
      original_title: r.original_title,
      year: r.release_date ? String(r.release_date).substring(0, 4) : '',
      overview: r.overview || '',
    })),
  };
}

function mcpAddToWatchlistTool(args: any): any {
  const rawTitle = args && args.title ? String(args.title).trim() : '';
  const rawYear = args && args.year ? String(args.year).trim() : '';
  const rawRemarques = args && args.remarques ? String(args.remarques).trim() : '';
  const explicitId = args && args.tmdb_id !== undefined && args.tmdb_id !== null
    ? Number(args.tmdb_id)
    : NaN;

  let tmdbId: number | null = !isNaN(explicitId) && explicitId > 0 ? explicitId : null;
  if (!tmdbId) {
    if (!rawTitle) {
      throw new Error('Fournissez au moins "title" ou "tmdb_id".');
    }
    const apiKey = getTmdbApiKey();
    tmdbId = findTmdbIdForRow(apiKey, rawTitle, rawYear, null);
    if (!tmdbId) {
      throw new Error(
        `Aucun film TMDB trouvé pour "${rawTitle}"${rawYear ? ` (${rawYear})` : ''}. ` +
        `Essayez d'abord l'outil search_tmdb pour obtenir le tmdb_id exact.`
      );
    }
  }

  const details = getTmdbDetails(tmdbId);
  const resolvedTitle = details.title || rawTitle;
  const resolvedYear = details.year || rawYear;

  // Prevent duplicates across both watched movies and A VOIR.
  const existing = getMovies();
  const candidateTitles = [normalizeName(resolvedTitle)];
  if (rawTitle && candidateTitles.indexOf(normalizeName(rawTitle)) === -1) {
    candidateTitles.push(normalizeName(rawTitle));
  }

  const duplicate = existing.find(m => {
    const mTitle = normalizeName(m['TITRE FILM'] || '');
    if (candidateTitles.indexOf(mTitle) === -1) return false;
    const mYear = m.YEAR ? String(m.YEAR).trim() : '';
    if (resolvedYear && mYear && mYear !== resolvedYear) return false;
    return true;
  });

  if (duplicate) {
    const inWatchlist = duplicate._source === 'watchlist';
    return {
      status: inWatchlist ? 'already_in_watchlist' : 'already_watched',
      message: inWatchlist
        ? `"${duplicate['TITRE FILM']}" (${duplicate.YEAR || resolvedYear}) est déjà dans votre liste À voir.`
        : `"${duplicate['TITRE FILM']}" (${duplicate.YEAR || resolvedYear}) est déjà dans votre liste de films vus (statut: ${duplicate.STATUS || 'Vu'}${duplicate.NOTE ? `, note: ${duplicate.NOTE}/20` : ''}).`,
    };
  }

  const message = addMovie({
    ...details,
    dateAdded: formatIsoDate(new Date()),
    status: 'À voir',
    suite: 'FALSE',
    note: '',
    remarques: rawRemarques,
  });

  return {
    status: 'added',
    message,
    movie: {
      tmdb_id: tmdbId,
      title: details.title,
      year: details.year,
      director: details.director,
      genres: details.genres,
      duration: details.duration,
      imdbScore: details.imdbScore,
      rtScore: details.rtScore,
      remarques: rawRemarques,
    },
  };
}

const MCP_TOOLS_MANIFEST = [
  {
    name: 'get_my_movies',
    description:
      "Lit la collection complète de l'utilisateur depuis Google Sheets (films vus avec notes /20 et remarques, films abandonnés, et liste 'À voir'). Utile avant de recommander des films pour éviter les doublons et connaître ses goûts.",
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          enum: ['all', 'vu', 'a_voir', 'abandonne'],
          description: "Filtrer par statut (par défaut 'all' = films vus + À voir).",
        },
        query: {
          type: 'string',
          description: 'Filtre texte optionnel (titre, réalisateur, acteur, genre, année, remarques).',
        },
        limit: {
          type: 'number',
          description: 'Nombre maximum de films à retourner (défaut 200, max 500).',
        },
      },
    },
  },
  {
    name: 'search_tmdb',
    description:
      "Recherche un film sur TMDB (métadonnées en français) afin d'obtenir son tmdb_id exact avant de l'ajouter à la liste À voir.",
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: {
        query: {
          type: 'string',
          description: 'Titre du film (en français ou titre original).',
        },
        year: {
          type: 'string',
          description: 'Année de sortie optionnelle (ex: 2016).',
        },
      },
    },
  },
  {
    name: 'add_to_watchlist',
    description:
      "Ajoute un film à l'onglet 'A VOIR' (liste À voir uniquement) en remplissant automatiquement toutes les métadonnées françaises TMDB + notes IMDb/Rotten Tomatoes. Vérifie les doublons dans les films déjà vus et dans À voir.",
    inputSchema: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Titre du film (français ou original).',
        },
        year: {
          type: 'string',
          description: 'Année de sortie optionnelle pour éviter les homonymes.',
        },
        tmdb_id: {
          type: 'number',
          description: 'ID TMDB exact si connu (prioritaire sur title/year).',
        },
        remarques: {
          type: 'string',
          description: 'Courte remarque optionnelle (ex: raison de la recommandation).',
        },
      },
    },
  },
];

function dispatchMcpTool(name: string, args: any): any {
  switch (name) {
    case 'get_my_movies':
      return mcpListMoviesTool(args);
    case 'search_tmdb':
      return mcpSearchTmdbTool(args);
    case 'add_to_watchlist':
      return mcpAddToWatchlistTool(args);
    default:
      throw new Error(`Outil inconnu : ${name}`);
  }
}

function handleMcpJsonRpc(req: any): any | null {
  const id = req && req.id !== undefined ? req.id : null;
  const method = req && typeof req.method === 'string' ? req.method : '';

  // JSON-RPC notifications have no id and need no result body.
  if (method.indexOf('notifications/') === 0) {
    return null;
  }

  if (method === 'initialize') {
    const requestedVersion = req.params && typeof req.params.protocolVersion === 'string'
      ? req.params.protocolVersion
      : MCP_SUPPORTED_PROTOCOL_VERSIONS[1];
    const protocolVersion = MCP_SUPPORTED_PROTOCOL_VERSIONS.indexOf(requestedVersion) !== -1
      ? requestedVersion
      : MCP_SUPPORTED_PROTOCOL_VERSIONS[1];
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'movie-tracker', version: '1.0.0' },
      },
    };
  }

  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: MCP_TOOLS_MANIFEST },
    };
  }

  if (method === 'tools/call') {
    const toolName = req.params && typeof req.params.name === 'string' ? req.params.name : '';
    const toolArgs = (req.params && req.params.arguments) || {};
    try {
      const output = dispatchMcpTool(toolName, toolArgs);
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
          isError: false,
        },
      };
    } catch (err: any) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: `Erreur: ${err.message || String(err)}` }],
          isError: true,
        },
      };
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
}

/**
 * HTTP POST endpoint supporting both:
 *   1. MCP Streamable HTTP (JSON-RPC 2.0: initialize, tools/list, tools/call)
 *   2. Simple JSON actions ({ action: "get_my_movies" | "search_tmdb" | "add_to_watchlist", ... })
 * Authenticated via ?key=<AI_API_KEY> (or body.key).
 */
function doPost(e: GoogleAppsScript.Events.DoPost): GoogleAppsScript.Content.TextOutput {
  let body: any = {};
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    body = JSON.parse(raw);
  } catch (_err) {
    return jsonTextOutput({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error: invalid JSON body.' },
    });
  }

  const providedKey =
    (e && e.parameter && e.parameter.key ? String(e.parameter.key) : '') ||
    (body && !Array.isArray(body) && body.key ? String(body.key) : '');

  if (!isValidAiApiKey(providedKey)) {
    return jsonTextOutput({
      jsonrpc: '2.0',
      id: body && !Array.isArray(body) && body.id !== undefined ? body.id : null,
      error: { code: -32001, message: 'Unauthorized: invalid or missing API key.' },
    });
  }

  // Handle MCP JSON-RPC 2.0 (single or batch)
  if (Array.isArray(body)) {
    const responses = body.map(handleMcpJsonRpc).filter(r => r !== null);
    return jsonTextOutput(responses);
  }

  if (body && (body.jsonrpc === '2.0' || typeof body.method === 'string')) {
    const response = handleMcpJsonRpc(body);
    return jsonTextOutput(response === null ? {} : response);
  }

  // Fallback: simple REST-style JSON ({ action, ... })
  if (body && typeof body.action === 'string') {
    try {
      const result = dispatchMcpTool(body.action, body);
      return jsonTextOutput({ ok: true, result });
    } catch (err: any) {
      return jsonTextOutput({ ok: false, error: err.message || String(err) });
    }
  }

  return jsonTextOutput({
    ok: false,
    error: 'Requête non reconnue : envoyez une requête MCP JSON-RPC 2.0 ou { "action": "get_my_movies" | "add_to_watchlist" }.',
  });
}
