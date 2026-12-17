import {
  type ExternalMovie,
  MoviesSource,
  MoviesSourceError,
} from '../../src/movies-sync/movies-source.js';

export const swapiFilm = (
  id: string,
  overrides: Partial<ExternalMovie> = {},
): ExternalMovie => ({
  externalId: id,
  title: `Film ${id}`,
  episodeId: Number(id),
  director: 'George Lucas',
  producer: 'Rick McCallum',
  releaseDate: `19${70 + Number(id)}-05-25`,
  openingCrawl: `Crawl ${id}`,
  ...overrides,
});

/** Reemplaza a SWAPI en los e2e: los tests controlan qué devuelve. */
export class FakeMoviesSource extends MoviesSource {
  movies: ExternalMovie[] = [];
  failure: string | null = null;

  async fetchAll(): Promise<ExternalMovie[]> {
    if (this.failure) throw new MoviesSourceError(this.failure);
    return structuredClone(this.movies);
  }
}
