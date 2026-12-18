import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { SnapshotCache } from '../common/cache/snapshot-cache.js';
import { KeyedLock } from '../common/concurrency/keyed-lock.js';
import { AppConfigService } from '../config/app-config.service.js';
import type { Movie } from './movie.model.js';
import { MoviesRepository } from './movies.repository.js';

/**
 * Catálogo de películas en memoria (ADR 0002): write-through en las
 * escrituras de la API, recarga completa tras el sync y TTL con
 * stale-while-revalidate para incorporar cambios hechos directo en la base.
 *
 * Las operaciones sobre una misma película (escrituras de la API y lecturas
 * que caen a la base) corren de a una con `exclusive()`: así la caché se
 * actualiza en el mismo orden en que se escribió la base, y una respuesta
 * tardía no pisa un dato más nuevo ni revive una película borrada.
 */
@Injectable()
export class MoviesCache implements OnApplicationBootstrap {
  private readonly logger = new Logger(MoviesCache.name);
  private readonly cache: SnapshotCache<string, Movie>;
  private readonly lock = new KeyedLock<string>();

  constructor(
    private readonly movies: MoviesRepository,
    config: AppConfigService,
  ) {
    this.cache = new SnapshotCache({
      name: 'movies',
      ttlMs: config.get('MOVIES_CACHE_TTL') * 1000,
      loader: () => movies.findAllActive(),
      staleWhileRevalidate: true,
    });
  }

  /** Carga inicial, para no empezar con el catálogo vacío. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.cache.refresh();
    } catch (error) {
      this.logger.error('No se pudo precargar el catálogo de películas', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  list(): Promise<Movie[]> {
    return this.cache.values();
  }

  /**
   * Busca en el snapshot; si no está (por ejemplo, se insertó directo en la
   * base y todavía no venció el TTL), consulta la base y la incorpora.
   */
  async get(id: string): Promise<Movie | null> {
    const cached = await this.cache.get(id);
    if (cached) {
      return cached;
    }
    return this.exclusive(id, async () => {
      const movie = await this.movies.findActiveById(id);
      if (movie) {
        this.cache.set(id, movie);
      }
      return movie;
    });
  }

  /**
   * Ejecuta `task` en exclusión mutua con las demás operaciones sobre la misma
   * película. Las escrituras de la API escriben la base y actualizan la caché
   * dentro de `task`.
   */
  exclusive<T>(id: string, task: () => Promise<T>): Promise<T> {
    return this.lock.run(id, task);
  }

  set(movie: Movie): void {
    this.cache.set(movie.id, movie);
  }

  delete(id: string): void {
    this.cache.delete(id);
  }

  refresh(): Promise<void> {
    return this.cache.refresh();
  }
}
