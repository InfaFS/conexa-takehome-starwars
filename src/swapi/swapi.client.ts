import { Logger } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service.js';
import {
  type ExternalMovie,
  MoviesSource,
  MoviesSourceError,
} from '../movies-sync/movies-source.js';
import { swapiFilmsResponseSchema } from './swapi.schemas.js';

export type Sleep = (ms: number) => Promise<void>;

const BASE_BACKOFF_MS = 500;

class RetryableError extends Error {}

/**
 * Adapter de SWAPI (https://www.swapi.tech). Timeout por request, reintentos
 * con backoff exponencial ante errores de red, 5xx o 429, y validación de la
 * respuesta antes de usarla (ADR 0003).
 *
 * Se instancia con una factory (ver SwapiModule): `sleep` es inyectable para
 * que los tests no esperen el backoff real.
 */
export class SwapiClient extends MoviesSource {
  private readonly logger = new Logger(SwapiClient.name);
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly retries: number;

  constructor(
    config: AppConfigService,
    private readonly sleep: Sleep = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {
    super();
    this.baseUrl = config.get('SWAPI_BASE_URL').replace(/\/+$/, '');
    this.timeoutMs = config.get('SWAPI_TIMEOUT_MS');
    this.retries = config.get('SWAPI_RETRIES');
  }

  async fetchAll(): Promise<ExternalMovie[]> {
    const body = await this.getWithRetries(`${this.baseUrl}/films`);
    const parsed = swapiFilmsResponseSchema.safeParse(body);
    if (!parsed.success) {
      throw new MoviesSourceError(
        `SWAPI devolvió una respuesta con un formato inesperado: ${parsed.error.issues
          .slice(0, 3)
          .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
          .join('; ')}`,
      );
    }
    return parsed.data.result.map(({ uid, properties }) => ({
      externalId: uid,
      title: properties.title,
      episodeId: properties.episode_id,
      director: properties.director,
      producer: properties.producer,
      releaseDate: properties.release_date,
      openingCrawl: properties.opening_crawl ?? null,
    }));
  }

  private async getWithRetries(url: string): Promise<unknown> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.get(url);
      } catch (error) {
        const retryable = error instanceof RetryableError;
        if (!retryable || attempt >= this.retries) {
          throw error instanceof MoviesSourceError
            ? error
            : new MoviesSourceError(
                `No se pudo consultar SWAPI: ${(error as Error).message}`,
                {
                  cause: error,
                },
              );
        }
        const delay = BASE_BACKOFF_MS * 2 ** attempt;
        this.logger.warn(`Falló el request a SWAPI, reintento en ${delay} ms`, {
          attempt: attempt + 1,
          error: (error as Error).message,
        });
        await this.sleep(delay);
      }
    }
  }

  private async get(url: string): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      // Error de red o timeout.
      throw new RetryableError((error as Error).message);
    }

    if (response.status >= 500 || response.status === 429) {
      throw new RetryableError(`HTTP ${response.status}`);
    }
    if (!response.ok) {
      throw new MoviesSourceError(`SWAPI respondió HTTP ${response.status}`);
    }
    try {
      return await response.json();
    } catch (error) {
      throw new MoviesSourceError('SWAPI devolvió un cuerpo que no es JSON', {
        cause: error,
      });
    }
  }
}
