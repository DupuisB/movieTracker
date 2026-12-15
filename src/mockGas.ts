interface MockMovie {
  I_Url?: string;
  T_Url?: string;
  DATE?: string;
  'TITRE FILM': string;
  YEAR?: string;
  REALISATEUR?: string;
  ACTEURS?: string;
  DUREE?: string;
  GENRES?: string;
  PLOT?: string;
  REMARQUES?: string;
  STATUS: string;
  'SUITE A VOIR (OU PREVUE)'?: string;
  IMDB?: string;
  RT?: string;
  NOTE?: string | number;
  _source: 'watched' | 'watchlist';
  _sortTs: number;
}

interface MockCatalogEntry {
  id: number;
  title: string;
  year: string;
  director: string;
  actors: string;
  genres: string;
  duration: string;
  plot: string;
  posterUrl?: string;
  trailerLink?: string;
  imdbLink?: string;
  imdbScore?: string;
  rtScore?: string;
}

const MOCK_LATENCY_MS = 180;

function norm(value: unknown): string {
  return String(value === null || value === undefined ? '' : value)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function isoToday(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dateToTs(iso?: string): number {
  if (!iso) return Date.now();
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime();
  }
  const d = new Date(iso);
  return isNaN(d.getTime()) ? Date.now() : d.getTime();
}

const MOCK_CATALOG: MockCatalogEntry[] = [
  {
    id: 329865,
    title: 'Arrival',
    year: '2016',
    director: 'Denis Villeneuve',
    actors: 'Amy Adams, Jeremy Renner, Forest Whitaker',
    genres: 'Drama, Science Fiction, Mystery',
    duration: '1h 56min',
    plot: 'Taking place after alien crafts land around the world, an expert linguist is recruited by the military to determine whether they come in peace or are a threat.',
    posterUrl: 'https://image.tmdb.org/t/p/w500/pEzNVQfdzYDzVK0XqxERIw2x2se.jpg',
    trailerLink: 'https://www.youtube.com/watch?v=tFMo3UJ4B4g',
    imdbLink: 'https://www.imdb.com/title/tt2543164/',
    imdbScore: '7.9',
    rtScore: '94',
  },
  {
    id: 335984,
    title: 'Blade Runner 2049',
    year: '2017',
    director: 'Denis Villeneuve',
    actors: 'Ryan Gosling, Harrison Ford, Ana de Armas',
    genres: 'Science Fiction, Drama',
    duration: '2h 44min',
    plot: 'Thirty years after the events of the first film, a new blade runner unearths a long-buried secret that has the potential to plunge what is left of society into chaos.',
    posterUrl: 'https://image.tmdb.org/t/p/w500/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg',
    trailerLink: 'https://www.youtube.com/watch?v=gCcx85zbxz4',
    imdbLink: 'https://www.imdb.com/title/tt1856101/',
    imdbScore: '8.0',
    rtScore: '88',
  },
  {
    id: 872585,
    title: 'Oppenheimer',
    year: '2023',
    director: 'Christopher Nolan',
    actors: 'Cillian Murphy, Emily Blunt, Matt Damon',
    genres: 'Drama, History',
    duration: '3h 0min',
    plot: 'The story of J. Robert Oppenheimer and his role in the development of the atomic bomb.',
    posterUrl: 'https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg',
    trailerLink: 'https://www.youtube.com/watch?v=uYPbbksJxIg',
    imdbLink: 'https://www.imdb.com/title/tt15398776/',
    imdbScore: '8.3',
    rtScore: '93',
  },
  {
    id: 129,
    title: 'Spirited Away',
    year: '2001',
    director: 'Hayao Miyazaki',
    actors: 'Rumi Hiiragi, Miyu Irino, Mari Natsuki',
    genres: 'Animation, Family, Fantasy',
    duration: '2h 5min',
    plot: 'A young girl wanders into a world ruled by gods, witches, and spirits, where humans are changed into beasts.',
    posterUrl: 'https://image.tmdb.org/t/p/w500/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg',
    trailerLink: 'https://www.youtube.com/watch?v=ByXuk9QqQkk',
    imdbLink: 'https://www.imdb.com/title/tt0245429/',
    imdbScore: '8.6',
    rtScore: '96',
  },
  {
    id: 603,
    title: 'The Matrix',
    year: '1999',
    director: 'Lana Wachowski',
    actors: 'Keanu Reeves, Laurence Fishburne, Carrie-Anne Moss',
    genres: 'Action, Science Fiction',
    duration: '2h 16min',
    plot: 'Set in the 22nd century, The Matrix tells the story of a computer hacker who joins a group of underground insurgents fighting the vast and powerful computers who now rule the earth.',
    posterUrl: 'https://image.tmdb.org/t/p/w500/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg',
    trailerLink: 'https://www.youtube.com/watch?v=vKQi3bBA1y8',
    imdbLink: 'https://www.imdb.com/title/tt0133093/',
    imdbScore: '8.7',
    rtScore: '83',
  },
  {
    id: 324857,
    title: 'Spider-Man: Into the Spider-Verse',
    year: '2018',
    director: 'Bob Persichetti',
    actors: 'Shameik Moore, Jake Johnson, Hailee Steinfeld',
    genres: 'Animation, Action, Adventure',
    duration: '1h 57min',
    plot: 'Teen Miles Morales becomes the Spider-Man of his universe and must join with five spider-powered individuals from other dimensions to stop a threat for all realities.',
    posterUrl: 'https://image.tmdb.org/t/p/w500/iiZZdoQBEYBv6id8su7ImL0oCbD.jpg',
    trailerLink: 'https://www.youtube.com/watch?v=g4Hbz2jLxvQ',
    imdbLink: 'https://www.imdb.com/title/tt4633694/',
    imdbScore: '8.4',
    rtScore: '97',
  },
];

const INITIAL_MOVIES: MockMovie[] = [
  {
    DATE: '2026-08-15',
    'TITRE FILM': 'Dune: Part Two',
    YEAR: '2024',
    REALISATEUR: 'Denis Villeneuve',
    ACTEURS: 'Timothée Chalamet, Zendaya, Rebecca Ferguson',
    DUREE: '2h 46min',
    GENRES: 'Science Fiction, Adventure',
    PLOT: 'Follow the mythic journey of Paul Atreides as he unites with Chani and the Fremen while on a warpath of revenge.',
    REMARQUES: 'Visuellement incroyable en IMAX.',
    STATUS: 'Vu',
    IMDB: '8.5',
    RT: '92',
    NOTE: 18,
    I_Url: 'https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
    T_Url: 'https://www.youtube.com/watch?v=Way9Dexny3w',
    _source: 'watched',
    _sortTs: dateToTs('2026-08-15'),
  },
  {
    DATE: '2026-08-12',
    'TITRE FILM': 'Arrival',
    YEAR: '2016',
    REALISATEUR: 'Denis Villeneuve',
    ACTEURS: 'Amy Adams, Jeremy Renner, Forest Whitaker',
    DUREE: '1h 56min',
    GENRES: 'Drama, Science Fiction, Mystery',
    PLOT: 'Taking place after alien crafts land around the world, an expert linguist is recruited by the military to determine whether they come in peace or are a threat.',
    REMARQUES: 'Recommandé par un ami.',
    STATUS: 'À voir',
    IMDB: '7.9',
    RT: '94',
    I_Url: 'https://image.tmdb.org/t/p/w500/pEzNVQfdzYDzVK0XqxERIw2x2se.jpg',
    T_Url: 'https://www.youtube.com/watch?v=tFMo3UJ4B4g',
    _source: 'watchlist',
    _sortTs: dateToTs('2026-08-12'),
  },
  {
    DATE: '2026-08-05',
    'TITRE FILM': 'Parasite',
    YEAR: '2019',
    REALISATEUR: 'Bong Joon-ho',
    ACTEURS: 'Song Kang-ho, Lee Sun-kyun, Cho Yeo-jeong',
    DUREE: '2h 12min',
    GENRES: 'Comedy, Thriller, Drama',
    PLOT: 'All unemployed, Ki-taek and his family take peculiar interest in the wealthy and glamorous Parks.',
    REMARQUES: 'Chef-d’œuvre, montage impeccable.',
    STATUS: 'Vu',
    IMDB: '8.5',
    RT: '99',
    NOTE: 19,
    I_Url: 'https://image.tmdb.org/t/p/w500/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
    T_Url: 'https://www.youtube.com/watch?v=5xH0HfJHsaY',
    _source: 'watched',
    _sortTs: dateToTs('2026-08-05'),
  },
  {
    DATE: '2026-07-28',
    'TITRE FILM': 'Blade Runner 2049',
    YEAR: '2017',
    REALISATEUR: 'Denis Villeneuve',
    ACTEURS: 'Ryan Gosling, Harrison Ford, Ana de Armas',
    DUREE: '2h 44min',
    GENRES: 'Science Fiction, Drama',
    PLOT: 'Thirty years after the events of the first film, a new blade runner unearths a long-buried secret.',
    REMARQUES: 'À regarder un soir tranquille.',
    STATUS: 'À voir',
    IMDB: '8.0',
    RT: '88',
    I_Url: 'https://image.tmdb.org/t/p/w500/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg',
    T_Url: 'https://www.youtube.com/watch?v=gCcx85zbxz4',
    _source: 'watchlist',
    _sortTs: dateToTs('2026-07-28'),
  },
  {
    DATE: '2026-07-19',
    'TITRE FILM': "Le Fabuleux Destin d'Amélie Poulain",
    YEAR: '2001',
    REALISATEUR: 'Jean-Pierre Jeunet',
    ACTEURS: 'Audrey Tautou, Mathieu Kassovitz, Rufus',
    DUREE: '2h 2min',
    GENRES: 'Comedy, Romance',
    PLOT: 'At a tiny Parisian café, the adorable yet painfully shy Amélie accidentally discovers a gift for helping others.',
    REMARQUES: 'Toujours aussi charmant.',
    STATUS: 'Vu',
    IMDB: '8.3',
    RT: '90',
    NOTE: 16.5,
    I_Url: 'https://image.tmdb.org/t/p/w500/nSxDa3M9aMvGVLoItzWTepQ5h5d.jpg',
    T_Url: 'https://www.youtube.com/watch?v=HUECWi5pX7o',
    _source: 'watched',
    _sortTs: dateToTs('2026-07-19'),
  },
  {
    DATE: '2026-07-02',
    'TITRE FILM': 'Tenet',
    YEAR: '2020',
    REALISATEUR: 'Christopher Nolan',
    ACTEURS: 'John David Washington, Robert Pattinson, Elizabeth Debicki',
    DUREE: '2h 30min',
    GENRES: 'Action, Thriller, Science Fiction',
    PLOT: 'Armed with only one word - Tenet - and fighting for the survival of the entire world, the Protagonist journeys through a twilight world of international espionage.',
    REMARQUES: 'Perdu le fil au bout d’une heure.',
    STATUS: 'Abandonné',
    IMDB: '7.3',
    RT: '69',
    NOTE: 10,
    I_Url: 'https://image.tmdb.org/t/p/w500/k68nPLbIST6NP96JmTxmZijEvCA.jpg',
    T_Url: 'https://www.youtube.com/watch?v=LdOM0x0XDMo',
    _source: 'watched',
    _sortTs: dateToTs('2026-07-02'),
  },
];

export function installMockGasIfNeeded(): boolean {
  const win = window as any;
  if (win.google?.script?.run) return false;

  const store: MockMovie[] = INITIAL_MOVIES.map(m => ({ ...m }));
  const dynamicCatalog = new Map<number, MockCatalogEntry>();

  function runAsync<T>(
    fn: () => T,
    onSuccess?: (res: T) => void,
    onFailure?: (err: Error) => void
  ) {
    window.setTimeout(() => {
      try {
        const result = fn();
        if (onSuccess) onSuccess(result);
      } catch (err: any) {
        if (onFailure) onFailure(err instanceof Error ? err : new Error(String(err)));
      }
    }, MOCK_LATENCY_MS);
  }

  function createRunner(
    onSuccess?: (res: any) => void,
    onFailure?: (err: Error) => void
  ): any {
    return {
      withSuccessHandler(handler: (res: any) => void) {
        return createRunner(handler, onFailure);
      },
      withFailureHandler(handler: (err: Error) => void) {
        return createRunner(onSuccess, handler);
      },
      getMovies() {
        runAsync(() => {
          return store
            .map(m => ({ ...m }))
            .sort((a, b) => (b._sortTs || 0) - (a._sortTs || 0));
        }, onSuccess, onFailure);
      },
      searchTmdb(query: string) {
        runAsync(() => {
          const q = norm(query);
          if (q.length < 2) return [];

          const matches = MOCK_CATALOG.filter(item =>
            norm(`${item.title} ${item.director} ${item.year}`).includes(q)
          );

          if (matches.length > 0) {
            return matches.map(m => ({
              id: m.id,
              title: m.title,
              year: m.year,
              poster_path: m.posterUrl,
              overview: m.plot,
            }));
          }

          // Synthetic fallback so any arbitrary query works during local UI testing.
          const syntheticId = 900000 + Math.abs(Array.from(q).reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7) % 90000);
          const cleanTitle = query.trim();
          dynamicCatalog.set(syntheticId, {
            id: syntheticId,
            title: cleanTitle,
            year: String(new Date().getFullYear()),
            director: 'Mock Director',
            actors: 'Actor One, Actor Two, Actor Three',
            genres: 'Drama',
            duration: '2h 0min',
            plot: `Synopsis simulé pour "${cleanTitle}" (mode démo local).`,
            imdbScore: '7.5',
            rtScore: '85',
          });
          return [
            {
              id: syntheticId,
              title: cleanTitle,
              year: String(new Date().getFullYear()),
              poster_path: undefined,
              overview: `Résultat simulé pour "${cleanTitle}" en mode dev local.`,
            },
          ];
        }, onSuccess, onFailure);
      },
      getTmdbDetails(tmdbId: number) {
        runAsync(() => {
          const found = MOCK_CATALOG.find(m => m.id === tmdbId) || dynamicCatalog.get(tmdbId);
          if (!found) throw new Error(`Film simulé introuvable (id=${tmdbId}).`);
          return {
            title: found.title,
            year: found.year,
            director: found.director,
            actors: found.actors,
            genres: found.genres,
            duration: found.duration,
            plot: found.plot,
            posterUrl: found.posterUrl,
            trailerLink: found.trailerLink,
            imdbLink: found.imdbLink,
            imdbScore: found.imdbScore || '',
            rtScore: found.rtScore || '',
            dateAdded: isoToday(),
            status: 'Vu',
            suite: 'FALSE',
            remarques: '',
            note: '',
          };
        }, onSuccess, onFailure);
      },
      addMovie(movieData: any) {
        runAsync(() => {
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

          const statusRaw = norm(movieData.status || 'Vu');
          const wantsWatchlist = ['A VOIR', 'A-VOIR', 'AVOIR', 'TO WATCH'].includes(statusRaw);
          const isSeen = ['VU', 'WATCHED', 'SEEN'].includes(statusRaw);
          const dateStr = movieData.dateAdded || isoToday();

          store.push({
            DATE: dateStr,
            'TITRE FILM': movieData.title || 'Sans titre',
            YEAR: movieData.year || '',
            REALISATEUR: movieData.director || '',
            ACTEURS: movieData.actors || '',
            DUREE: movieData.duration || '',
            GENRES: movieData.genres || '',
            PLOT: movieData.plot || '',
            REMARQUES: movieData.remarques || '',
            STATUS: wantsWatchlist ? 'À voir' : (movieData.status || 'Vu'),
            'SUITE A VOIR (OU PREVUE)': movieData.suite ? String(movieData.suite).toUpperCase() : 'FALSE',
            IMDB: movieData.imdbScore || '',
            RT: movieData.rtScore || '',
            NOTE: parsedNote,
            I_Url: movieData.posterUrl || undefined,
            T_Url: movieData.trailerLink || movieData.imdbLink || undefined,
            _source: wantsWatchlist ? 'watchlist' : 'watched',
            _sortTs: dateToTs(dateStr),
          });

          let removedNotice = '';
          if (!wantsWatchlist && isSeen) {
            const targetTitle = norm(movieData.title);
            const targetYear = String(movieData.year || '').trim();
            let removed = 0;
            for (let i = store.length - 1; i >= 0; i--) {
              if (store[i]._source !== 'watchlist') continue;
              if (norm(store[i]['TITRE FILM']) !== targetTitle) continue;
              const rowYear = String(store[i].YEAR || '').trim();
              if (targetYear && rowYear && rowYear !== targetYear) continue;
              store.splice(i, 1);
              removed++;
            }
            if (removed > 0) removedNotice = " — retiré de 'A VOIR'";
          }

          const targetSheetName = wantsWatchlist ? 'A VOIR' : 'Reading Log';
          return `"${movieData.title}" ajouté avec succès à '${targetSheetName}'${removedNotice} !`;
        }, onSuccess, onFailure);
      },
    };
  }

  win.google = {
    script: {
      run: createRunner(),
    },
  };

  console.info('[Movie Tracker] Mode démo local actif (google.script.run simulé en mémoire).');
  return true;
}
