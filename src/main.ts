  // --- Module Declaration ---
  export {};

  interface GoogleScriptRun {
    withSuccessHandler(handler: Function): GoogleScriptRun;
    withFailureHandler(handler: (error: Error) => void): GoogleScriptRun;
    getMovies(): void;
    searchTmdb(query: string): void;
    getTmdbDetails(tmdbId: number): void;
    addMovie(movieData: MovieDetails): void;
  }

  declare const google: {
    script: { run: GoogleScriptRun; };
  };

  declare const bootstrap: any;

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
      REMARQUES?: string;
      STATUS?: string;
      IMDB?: string;
      RT?: string;
      NOTE?: string | number;
      GENRES?: string;
      PLOT?: string;
      _source?: 'watched' | 'watchlist';
      _sortTs?: number;
      [key: string]: any;
  }

  interface TmdbResult {
      id: number;
      title: string;
      overview: string;
      year: string;
      poster_path?: string;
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

  const POSTER_FALLBACK_SVG =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='300' viewBox='0 0 200 300'%3E%3Crect width='200' height='300' fill='%23f1f5f9'/%3E%3Ctext x='100' y='158' text-anchor='middle' font-size='48'%3E%F0%9F%8E%AC%3C/text%3E%3C/svg%3E";

  type StatusFilter = 'all' | 'vu' | 'a-voir' | 'abandonne';
  type SortOption = 'date-desc' | 'note-desc' | 'imdb-desc' | 'year-desc' | 'title-asc';

  let feedbackTimer: number | null = null;
  let loadedMovies: Movie[] = [];
  let activeStatusFilter: StatusFilter = 'all';
  let filterQuery = '';
  let sortBy: SortOption = 'date-desc';

  // --- DOM ---
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

  const searchInput = $<HTMLInputElement>('searchInput');
  const searchButton = $<HTMLButtonElement>('searchButton');
  const searchSpinner = $('searchSpinner');
  const searchIcon = $('searchIcon');
  const searchResultsDiv = $('searchResults');
  const searchErrorDiv = $('searchError');
  const collectionControls = $('collectionControls');
  const collectionFilterInput = $<HTMLInputElement>('collectionFilterInput');
  const collectionSortSelect = $<HTMLSelectElement>('collectionSortSelect');
  const statusFilterBar = $('statusFilterBar');
  const movieListLoadingDiv = $('movieListLoading');
  const movieListErrorDiv = $('movieListError');
  const movieGrid = $('movieGrid');
  const movieCountEl = $('movieCount');
  const addFeedbackDiv = $('addFeedback');
  const modalErrorDiv = $('modalError');
  const saveMovieButton = $<HTMLButtonElement>('saveMovieButton');
  const saveSpinner = $('saveSpinner');
  const addMovieModal = new bootstrap.Modal(document.getElementById('addMovieModal'));

  // --- Events ---
  document.addEventListener('DOMContentLoaded', async () => {
    if (import.meta.env.DEV) {
      const { installMockGasIfNeeded } = await import('./mockGas');
      if (installMockGasIfNeeded()) {
        const header = document.querySelector('.app-header');
        if (header) {
          const badge = document.createElement('div');
          badge.className = 'dev-mock-banner';
          badge.textContent = 'Mode démo local — données simulées en mémoire';
          header.appendChild(badge);
        }
      }
    }
    loadMovies();
  });
  saveMovieButton.addEventListener('click', handleSaveMovie);
  searchButton.addEventListener('click', handleSearch);

  searchInput.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); handleSearch(); }
  });

  searchResultsDiv.addEventListener('click', (e: MouseEvent) => {
    const btn = (e.target as HTMLElement).closest('.btn-add-movie') as HTMLButtonElement | null;
    if (btn?.dataset.tmdbId) {
      const tmdbId = parseInt(btn.dataset.tmdbId, 10);
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner spinner-sm"></span>';
      handleAddMovie(tmdbId, btn);
    }
  });

  movieGrid.addEventListener('click', (e: MouseEvent) => {
    const resetBtn = (e.target as HTMLElement).closest('.btn-reset-filters') as HTMLButtonElement | null;
    if (resetBtn) {
      resetCollectionFilters();
      return;
    }

    const btn = (e.target as HTMLElement).closest('.btn-mark-seen') as HTMLButtonElement | null;
    if (!btn?.dataset.movieIndex) return;
    const idx = parseInt(btn.dataset.movieIndex, 10);
    const movie = loadedMovies[idx];
    if (!movie) return;
    openMarkAsSeenModal(movie);
  });

  collectionFilterInput.addEventListener('input', () => {
    filterQuery = collectionFilterInput.value;
    renderFilteredMovies();
  });

  collectionSortSelect.addEventListener('change', () => {
    sortBy = collectionSortSelect.value as SortOption;
    renderFilteredMovies();
  });

  statusFilterBar.addEventListener('click', (e: MouseEvent) => {
    const pill = (e.target as HTMLElement).closest('.filter-pill') as HTMLButtonElement | null;
    if (!pill?.dataset.statusFilter) return;
    activeStatusFilter = pill.dataset.statusFilter as StatusFilter;
    updateStatusPillActiveState();
    renderFilteredMovies();
  });

  // --- Helpers ---
  function showLoading(spinner: HTMLElement, button?: HTMLButtonElement | null) {
    spinner.classList.remove('d-none');
    if (button) button.disabled = true;
    if (spinner === searchSpinner) searchIcon.classList.add('d-none');
    clearFeedback();
    searchErrorDiv.classList.add('d-none');
  }

  function hideLoading(spinner: HTMLElement, button?: HTMLButtonElement | null) {
    spinner.classList.add('d-none');
    if (button) button.disabled = false;
    if (spinner === searchSpinner) searchIcon.classList.remove('d-none');
  }

  function showError(msg: string, el: HTMLElement) {
    el.textContent = msg;
    el.classList.remove('d-none');
  }

  function showFeedback(msg: string, ok: boolean = true) {
    if (feedbackTimer !== null) {
      window.clearTimeout(feedbackTimer);
      feedbackTimer = null;
    }
    addFeedbackDiv.textContent = msg;
    addFeedbackDiv.className = `alert ${ok ? 'alert-success' : 'alert-danger'}`;
    addFeedbackDiv.classList.remove('d-none');
    if (ok) {
      const durationMs = msg.includes('(') ? 7000 : 4500;
      feedbackTimer = window.setTimeout(() => clearFeedback(), durationMs);
    }
  }

  function clearFeedback() {
    if (feedbackTimer !== null) {
      window.clearTimeout(feedbackTimer);
      feedbackTimer = null;
    }
    addFeedbackDiv.classList.add('d-none');
    addFeedbackDiv.textContent = '';
    addFeedbackDiv.className = 'alert d-none';
  }

  function clearModalError() {
    modalErrorDiv.classList.add('d-none');
    modalErrorDiv.textContent = '';
  }

  function escHtml(s: string): string {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url?: string): string {
    if (!url) return '';
    const trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed)) return '';
    return escHtml(trimmed);
  }

  function todayIsoDate(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function toIsoDateInputValue(value?: string): string {
    if (!value) return todayIsoDate();
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const d = String(parsed.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    return todayIsoDate();
  }

  // --- Status badge helper ---
  function statusBadge(status?: string): string {
    if (!status) return '';
    const s = status.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    if (s === 'vu') return '<span class="badge badge-status badge-vu">Vu</span>';
    if (s === 'a voir' || s === 'a-voir' || s === 'avoir' || s === 'to watch') {
      return '<span class="badge badge-status badge-a-voir">À voir</span>';
    }
    if (s === 'abandonne') return '<span class="badge badge-status badge-abandonne">Abandonné</span>';
    return `<span class="badge badge-status badge-abandonne">${escHtml(status)}</span>`;
  }

  // --- Score pills ---
  function scorePills(movie: Movie): string {
    let html = '';
    if (movie.IMDB && String(movie.IMDB).trim() && String(movie.IMDB) !== 'N/A')
      html += `<span class="badge badge-imdb">IMDb ${escHtml(String(movie.IMDB))}</span>`;
    if (movie.RT && String(movie.RT).trim() && String(movie.RT) !== 'N/A')
      html += `<span class="badge badge-rt">RT ${escHtml(String(movie.RT))}%</span>`;
    if (movie.NOTE && String(movie.NOTE).trim())
      html += `<span class="badge badge-note">${escHtml(String(movie.NOTE))}/20</span>`;
    return html;
  }

  // --- Core Functions ---

  function normalizeText(value: unknown): string {
    return String(value === null || value === undefined ? '' : value)
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function canonicalStatusKey(movie: Movie): 'vu' | 'a-voir' | 'abandonne' | 'other' {
    if (isWatchlistMovie(movie)) return 'a-voir';
    const s = normalizeText(movie.STATUS);
    if (s === 'vu' || s === 'watched' || s === 'seen') return 'vu';
    if (s === 'abandonne') return 'abandonne';
    return 'other';
  }

  function parseNumeric(value: unknown): number {
    if (value === null || value === undefined || value === '') return -Infinity;
    const n = parseFloat(String(value).replace(',', '.'));
    return isNaN(n) ? -Infinity : n;
  }

  function updateStatusPillActiveState() {
    statusFilterBar.querySelectorAll<HTMLButtonElement>('.filter-pill').forEach(pill => {
      pill.classList.toggle('active', pill.dataset.statusFilter === activeStatusFilter);
    });
  }

  function updateStatusPillCounts() {
    const counts = { all: loadedMovies.length, vu: 0, 'a-voir': 0, abandonne: 0 };
    loadedMovies.forEach(movie => {
      const key = canonicalStatusKey(movie);
      if (key === 'vu' || key === 'a-voir' || key === 'abandonne') {
        counts[key]++;
      }
    });

    const labels: Record<StatusFilter, string> = {
      all: 'Tous',
      vu: 'Vu',
      'a-voir': 'À voir',
      abandonne: 'Abandonné',
    };

    statusFilterBar.querySelectorAll<HTMLButtonElement>('.filter-pill').forEach(pill => {
      const key = pill.dataset.statusFilter as StatusFilter;
      if (key && key in labels) {
        pill.textContent = `${labels[key]} (${counts[key]})`;
      }
    });
  }

  function resetCollectionFilters() {
    filterQuery = '';
    activeStatusFilter = 'all';
    collectionFilterInput.value = '';
    updateStatusPillActiveState();
    renderFilteredMovies();
  }

  function loadMovies(preserveFeedback: boolean = false) {
    movieListLoadingDiv.classList.remove('d-none');
    movieListErrorDiv.classList.add('d-none');
    collectionControls.classList.add('d-none');
    movieGrid.innerHTML = '';
    movieCountEl.textContent = '';
    if (!preserveFeedback) clearFeedback();

    google.script.run
      .withSuccessHandler(displayMovies)
      .withFailureHandler((err: Error) => {
        showError("Erreur de chargement: " + err.message, movieListErrorDiv);
        movieListLoadingDiv.classList.add('d-none');
      })
      .getMovies();
  }

  function isWatchlistMovie(movie: Movie): boolean {
    if (movie._source === 'watchlist') return true;
    if (!movie.STATUS) return false;
    const s = movie.STATUS.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    return s === 'a voir' || s === 'a-voir' || s === 'avoir' || s === 'to watch';
  }

  function openMarkAsSeenModal(movie: Movie) {
    const trailerOrImdb = movie.T_Url || '';
    const isImdb = /imdb\.com/i.test(trailerOrImdb);
    populateAndShowModal({
      title: movie['TITRE FILM'] || '',
      year: movie.YEAR ? String(movie.YEAR) : '',
      director: movie.REALISATEUR ? String(movie.REALISATEUR) : '',
      actors: movie.ACTEURS ? String(movie.ACTEURS) : '',
      genres: movie.GENRES ? String(movie.GENRES) : '',
      duration: movie.DUREE ? String(movie.DUREE) : '',
      plot: movie.PLOT ? String(movie.PLOT) : '',
      posterUrl: movie.I_Url || '',
      trailerLink: !isImdb ? trailerOrImdb : '',
      imdbLink: isImdb ? trailerOrImdb : '',
      imdbScore: movie.IMDB ? String(movie.IMDB) : '',
      rtScore: movie.RT ? String(movie.RT) : '',
      remarques: movie.REMARQUES ? String(movie.REMARQUES) : '',
      note: movie.NOTE !== undefined && movie.NOTE !== null ? String(movie.NOTE) : '',
      dateAdded: todayIsoDate(),
      status: 'Vu',
      suite: String(movie['SUITE A VOIR (OU PREVUE)'] || 'FALSE').toUpperCase() === 'TRUE' ? 'TRUE' : 'FALSE',
    });
  }

  function displayMovies(movies: Movie[]) {
    movieListLoadingDiv.classList.add('d-none');
    loadedMovies = movies || [];

    if (loadedMovies.length === 0) {
      collectionControls.classList.add('d-none');
      movieGrid.innerHTML = '<div class="empty-state"><p>Aucun film dans la liste.<br>Recherchez un film ci-dessus pour commencer !</p></div>';
      movieCountEl.textContent = '0 films';
      return;
    }

    collectionControls.classList.remove('d-none');
    updateStatusPillCounts();
    updateStatusPillActiveState();
    renderFilteredMovies();
  }

  function renderFilteredMovies() {
    const queryNorm = normalizeText(filterQuery);
    const total = loadedMovies.length;

    const entries = loadedMovies
      .map((movie, index) => ({ movie, index }))
      .filter(({ movie }) => {
        if (activeStatusFilter !== 'all' && canonicalStatusKey(movie) !== activeStatusFilter) {
          return false;
        }
        if (!queryNorm) return true;
        const haystack = normalizeText([
          movie['TITRE FILM'],
          movie.REALISATEUR,
          movie.ACTEURS,
          movie.GENRES,
          movie.YEAR,
          movie.REMARQUES,
          movie.PLOT,
        ].join(' '));
        return haystack.includes(queryNorm);
      });

    entries.sort((a, b) => {
      switch (sortBy) {
        case 'note-desc':
          return parseNumeric(b.movie.NOTE) - parseNumeric(a.movie.NOTE)
            || (b.movie._sortTs || 0) - (a.movie._sortTs || 0);
        case 'imdb-desc':
          return parseNumeric(b.movie.IMDB) - parseNumeric(a.movie.IMDB)
            || (b.movie._sortTs || 0) - (a.movie._sortTs || 0);
        case 'year-desc':
          return parseNumeric(b.movie.YEAR) - parseNumeric(a.movie.YEAR)
            || (b.movie._sortTs || 0) - (a.movie._sortTs || 0);
        case 'title-asc':
          return String(a.movie['TITRE FILM'] || '').localeCompare(
            String(b.movie['TITRE FILM'] || ''),
            'fr',
            { sensitivity: 'base' }
          );
        case 'date-desc':
        default:
          return (b.movie._sortTs || 0) - (a.movie._sortTs || 0);
      }
    });

    const isFiltered = activeStatusFilter !== 'all' || queryNorm.length > 0;
    movieCountEl.textContent = isFiltered
      ? `${entries.length} / ${total} film${total > 1 ? 's' : ''}`
      : `${total} film${total > 1 ? 's' : ''}`;

    if (entries.length === 0) {
      movieGrid.innerHTML = `
        <div class="empty-state">
          <p>Aucun film ne correspond à votre filtre.</p>
          <button type="button" class="btn btn-secondary btn-sm btn-reset-filters" style="margin-top:0.75rem">
            Réinitialiser les filtres
          </button>
        </div>
      `;
      return;
    }

    movieGrid.innerHTML = entries.map(({ movie, index }) => {
      const fromWatchlist = isWatchlistMovie(movie);
      const posterUrl = safeUrl(movie.I_Url);
      const trailerUrl = safeUrl(movie.T_Url);
      const posterImg = posterUrl
        ? `<img src="${posterUrl}" alt="" class="movie-poster" loading="lazy">`
        : '<div class="movie-poster" style="display:flex;align-items:center;justify-content:center;font-size:1.5rem">🎬</div>';

      const title = escHtml(movie['TITRE FILM'] || 'Sans titre');
      const year = movie.YEAR ? escHtml(String(movie.YEAR)) : '';
      const director = movie.REALISATEUR ? escHtml(String(movie.REALISATEUR)) : '';
      const displayStatus = fromWatchlist ? 'À voir' : movie.STATUS;

      const actions: string[] = [];
      if (fromWatchlist) {
        actions.push(
          `<button type="button" class="btn-mark-seen" data-movie-index="${index}" title="Marquer comme vu"><i class="fa-solid fa-check"></i></button>`
        );
      }
      if (trailerUrl) actions.push(`<a href="${trailerUrl}" target="_blank" rel="noopener noreferrer" title="Trailer / IMDb"><i class="fa-solid fa-clapperboard"></i></a>`);
      if (posterUrl) actions.push(`<a href="${posterUrl}" target="_blank" rel="noopener noreferrer" title="Affiche"><i class="fa-solid fa-image"></i></a>`);

      return `
        <div class="movie-card${fromWatchlist ? ' movie-card-watchlist' : ''}">
          ${posterImg}
          <div class="movie-info">
            <div class="movie-title-row">
              <span class="movie-title">${title}</span>
              <span class="movie-year">${year}</span>
            </div>
            ${director ? `<div class="movie-meta">${director}</div>` : ''}
            <div class="movie-tags">
              ${statusBadge(displayStatus)}
              ${scorePills(movie)}
            </div>
          </div>
          ${actions.length ? `<div class="movie-actions">${actions.join('')}</div>` : ''}
        </div>
      `;
    }).join('');
  }

  function handleSearch() {
    const query = searchInput.value.trim();
    if (query.length < 2) {
      showError("Veuillez entrer au moins 2 caractères.", searchErrorDiv);
      return;
    }

    showLoading(searchSpinner, searchButton);
    searchResultsDiv.innerHTML = '';
    searchErrorDiv.classList.add('d-none');
    clearFeedback();

    google.script.run
      .withSuccessHandler(displaySearchResults)
      .withFailureHandler((err: Error) => {
        showError("Erreur TMDB: " + err.message, searchErrorDiv);
        hideLoading(searchSpinner, searchButton);
      })
      .searchTmdb(query);
  }

  function displaySearchResults(results: TmdbResult[]) {
    hideLoading(searchSpinner, searchButton);
    if (!results || results.length === 0) {
      searchResultsDiv.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--text-muted)">Aucun résultat.</p>';
      return;
    }

    searchResultsDiv.innerHTML = results.map(movie => {
      const safeTitle = escHtml(movie.title);
      const safeYear = escHtml(String(movie.year || 'N/A'));
      const safeOverview = movie.overview ? escHtml(movie.overview) : 'Pas de description.';
      const posterUrl = safeUrl(movie.poster_path);
      const posterEl = posterUrl
        ? `<img src="${posterUrl}" alt="${safeTitle}" loading="lazy">`
        : '<div class="search-poster-fallback" aria-hidden="true">🎬</div>';

      return `
        <div class="search-card">
          ${posterEl}
          <div class="search-card-body">
            <h5>${safeTitle} (${safeYear})</h5>
            <p>${safeOverview}</p>
            <button class="btn btn-success btn-sm btn-add-movie" data-tmdb-id="${escHtml(String(movie.id))}">
              <i class="fas fa-plus"></i> Ajouter
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  // --- Modal ---
  function populateAndShowModal(d: MovieDetails) {
    clearModalError();
    const setVal = (id: string, val: string) => { const el = $<HTMLInputElement>(id); if (el) el.value = val || ''; };
    const setCheck = (id: string, v: boolean) => { const el = $<HTMLInputElement>(id); if (el) el.checked = v; };
    const setText = (id: string, t: string) => { const el = $(id); if (el) el.textContent = t; };

    const poster = $<HTMLImageElement>('modalPoster');
    const validPoster = d.posterUrl && /^https?:\/\//i.test(d.posterUrl.trim()) ? d.posterUrl.trim() : '';
    if (poster) poster.src = validPoster || POSTER_FALLBACK_SVG;

    setText('modalTitleYear', `${d.title || 'Inconnu'} (${d.year || 'N/A'})`);
    setText('modalDirector', d.director || 'N/A');
    setText('modalActors', d.actors || 'N/A');
    setText('modalGenres', d.genres || 'N/A');
    setText('modalDuration', d.duration || 'N/A');
    setText('modalPlotDisplay', d.plot || '');

    setVal('modalDate', toIsoDateInputValue(d.dateAdded));
    setVal('modalStatus', d.status || 'Vu');
    setCheck('modalSuiteCheck', String(d.suite).toUpperCase() === 'TRUE');
    setVal('modalNote', d.note || '');
    setVal('modalRemarques', d.remarques || '');

    setVal('modalTitle', d.title || '');
    setVal('modalYear', d.year || '');
    setVal('modalDirectorHidden', d.director || '');
    setVal('modalActorsHidden', d.actors || '');
    setVal('modalGenresHidden', d.genres || '');
    setVal('modalDurationHidden', d.duration || '');
    setVal('modalPlotHidden', d.plot || '');
    setVal('modalImdbLink', d.imdbLink || '');
    setVal('modalTrailerLink', d.trailerLink || '');
    setVal('modalPosterUrl', validPoster);
    setVal('modalImdbScore', d.imdbScore || '');
    setVal('modalRtScore', d.rtScore || '');

    addMovieModal.show();
  }

  function handleSaveMovie() {
    clearModalError();
    const v = (id: string) => $<HTMLInputElement>(id).value;
    const c = (id: string) => $<HTMLInputElement>(id).checked;

    const noteRaw = v('modalNote').trim().replace(',', '.');
    if (noteRaw !== '') {
      const n = parseFloat(noteRaw);
      if (isNaN(n) || n < 0 || n > 20) {
        showError('La note doit être comprise entre 0 et 20.', modalErrorDiv);
        return;
      }
    }

    showLoading(saveSpinner, saveMovieButton);
    clearFeedback();

    const movieData: MovieDetails = {
      dateAdded: v('modalDate'), status: v('modalStatus'),
      suite: c('modalSuiteCheck') ? 'TRUE' : 'FALSE',
      note: noteRaw, remarques: v('modalRemarques'),
      title: v('modalTitle'), year: v('modalYear'),
      director: v('modalDirectorHidden'), actors: v('modalActorsHidden'),
      genres: v('modalGenresHidden'), duration: v('modalDurationHidden'),
      plot: v('modalPlotHidden'),
      imdbLink: v('modalImdbLink'), trailerLink: v('modalTrailerLink'),
      posterUrl: v('modalPosterUrl'),
      imdbScore: v('modalImdbScore'), rtScore: v('modalRtScore'),
    };

    google.script.run
      .withSuccessHandler((resp: string) => {
        hideLoading(saveSpinner, saveMovieButton);
        addMovieModal.hide();
        showFeedback(resp, true);
        loadMovies(true);
      })
      .withFailureHandler((err: Error) => {
        hideLoading(saveSpinner, saveMovieButton);
        showError("Erreur: " + err.message, modalErrorDiv);
      })
      .addMovie(movieData);
  }

  function handleAddMovie(tmdbId: number, btn: HTMLButtonElement) {
    clearFeedback();
    google.script.run
      .withSuccessHandler((details: MovieDetails) => {
        populateAndShowModal(details);
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-plus"></i> Ajouter';
      })
      .withFailureHandler((err: Error) => {
        showFeedback("Erreur: " + err.message, false);
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-plus"></i> Ajouter';
      })
      .getTmdbDetails(tmdbId);
  }
