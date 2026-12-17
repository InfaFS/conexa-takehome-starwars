import type { Movie } from '../movies/movie.model.js';

export type Episode = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** UUID fijo por episodio: los ids del listado sirven para pedir el detalle. */
export const sagaFilmId = (episode: Episode) =>
  `5a6a0000-0000-4000-8000-00000000000${episode}`;

const SINCE = new Date('1977-05-25T00:00:00Z');

const film = (
  episodeId: Episode,
  title: string,
  releaseDate: string,
  director: string,
  producer: string,
): Movie => ({
  id: sagaFilmId(episodeId),
  externalId: null,
  syncLocked: true,
  title,
  episodeId,
  director,
  producer,
  releaseDate,
  openingCrawl: null,
  createdAt: SINCE,
  updatedAt: SINCE,
});

/** La saga completa, en memoria, ordenada por fecha de estreno como el catálogo real. */
export const SAGA: readonly Movie[] = [
  film(
    4,
    'A New Hope',
    '1977-05-25',
    'George Lucas',
    'Gary Kurtz, Rick McCallum',
  ),
  film(
    5,
    'The Empire Strikes Back',
    '1980-05-17',
    'Irvin Kershner',
    'Gary Kurtz, Rick McCallum',
  ),
  film(
    6,
    'Return of the Jedi',
    '1983-05-25',
    'Richard Marquand',
    'Howard G. Kazanjian, George Lucas, Rick McCallum',
  ),
  film(1, 'The Phantom Menace', '1999-05-19', 'George Lucas', 'Rick McCallum'),
  film(
    2,
    'Attack of the Clones',
    '2002-05-16',
    'George Lucas',
    'Rick McCallum',
  ),
  film(3, 'Revenge of the Sith', '2005-05-19', 'George Lucas', 'Rick McCallum'),
  film(
    7,
    'The Force Awakens',
    '2015-12-18',
    'J. J. Abrams',
    'Kathleen Kennedy, J. J. Abrams, Bryan Burk',
  ),
  film(
    8,
    'The Last Jedi',
    '2017-12-15',
    'Rian Johnson',
    'Kathleen Kennedy, Ram Bergman',
  ),
  film(
    9,
    'The Rise of Skywalker',
    '2019-12-20',
    'J. J. Abrams',
    'Kathleen Kennedy, J. J. Abrams, Michelle Rejwan',
  ),
];
