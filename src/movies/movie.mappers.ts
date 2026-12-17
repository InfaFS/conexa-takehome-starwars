import type { Movie } from './movie.model.js';

/** Lo que muestra el listado: solo los datos principales (el resto, en el detalle). */
export interface MovieListItem {
  id: string;
  title: string;
  episodeId: number | null;
  releaseDate: string;
  director: string;
  /** Solo con el permiso `movies:sync-metadata`. */
  externalId?: string | null;
  /** Solo con el permiso `movies:sync-metadata`. */
  syncLocked?: boolean;
}

export function toMovieListItem(
  movie: Movie,
  includeSyncMetadata: boolean,
): MovieListItem {
  const item: MovieListItem = {
    id: movie.id,
    title: movie.title,
    episodeId: movie.episodeId,
    releaseDate: movie.releaseDate,
    director: movie.director,
  };
  if (includeSyncMetadata) {
    item.externalId = movie.externalId;
    item.syncLocked = movie.syncLocked;
  }
  return item;
}

/** El detalle: la película completa, sin los metadatos de sincronización. */
export type MovieDetail = Omit<Movie, 'externalId' | 'syncLocked'>;

export function toMovieDetail(movie: Movie): MovieDetail {
  return {
    id: movie.id,
    title: movie.title,
    episodeId: movie.episodeId,
    director: movie.director,
    producer: movie.producer,
    releaseDate: movie.releaseDate,
    openingCrawl: movie.openingCrawl,
    createdAt: movie.createdAt,
    updatedAt: movie.updatedAt,
  };
}
