/** Película tal como la maneja la aplicación (sin borrar). */
export interface Movie {
  id: string;
  externalId: string | null;
  syncLocked: boolean;
  title: string;
  episodeId: number | null;
  director: string;
  producer: string;
  releaseDate: string;
  openingCrawl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Campos editables de una película. */
export interface MovieFields {
  title: string;
  episodeId: number | null;
  director: string;
  producer: string;
  releaseDate: string;
  openingCrawl: string | null;
}
