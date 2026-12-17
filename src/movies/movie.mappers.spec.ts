import { toMovieDetail, toMovieListItem } from './movie.mappers.js';
import type { Movie } from './movie.model.js';

const movie: Movie = {
  id: 'm1',
  externalId: '1',
  syncLocked: true,
  title: 'A New Hope',
  episodeId: 4,
  director: 'George Lucas',
  producer: 'Gary Kurtz',
  releaseDate: '1977-05-25',
  openingCrawl: 'It is a period of civil war.',
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

describe('toMovieListItem', () => {
  it('sin el permiso devuelve solo los datos principales', () => {
    expect(toMovieListItem(movie, false)).toEqual({
      id: 'm1',
      title: 'A New Hope',
      episodeId: 4,
      releaseDate: '1977-05-25',
      director: 'George Lucas',
    });
  });

  it('con el permiso agrega externalId y syncLocked', () => {
    expect(toMovieListItem(movie, true)).toEqual(
      expect.objectContaining({ externalId: '1', syncLocked: true }),
    );
  });
});

describe('toMovieDetail', () => {
  it('devuelve la película completa sin los metadatos de sincronización', () => {
    const detail = toMovieDetail(movie);
    expect(detail).not.toHaveProperty('externalId');
    expect(detail).not.toHaveProperty('syncLocked');
    expect(detail).toEqual(
      expect.objectContaining({
        producer: 'Gary Kurtz',
        openingCrawl: 'It is a period of civil war.',
      }),
    );
  });
});
