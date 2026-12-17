import type { MovieFields } from '../movies/movie.model.js';

/** Película tal como la entrega una fuente externa. */
export interface ExternalMovie extends MovieFields {
  externalId: string;
}

/**
 * Puerto de la sincronización: de dónde salen las películas externas.
 * SWAPI es un adapter; los tests usan un fake (ADR 0004).
 */
export abstract class MoviesSource {
  abstract fetchAll(): Promise<ExternalMovie[]>;
}

/** La fuente no respondió o respondió algo inválido. */
export class MoviesSourceError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'MoviesSourceError';
  }
}
