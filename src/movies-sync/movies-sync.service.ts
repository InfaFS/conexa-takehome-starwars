import { Injectable, Logger } from '@nestjs/common';
import { MoviesCache } from '../movies/movies.cache.js';
import { MoviesSource } from './movies-source.js';
import { MoviesSyncRepository } from './movies-sync.repository.js';
import { computeSyncPlan, type SyncSummary } from './sync-plan.js';

export type SyncTrigger = 'manual' | 'cron' | 'startup';

/** Ya hay una sincronización en curso. */
export class SyncInProgressError extends Error {
  constructor() {
    super('Ya hay una sincronización en curso');
    this.name = 'SyncInProgressError';
  }
}

/**
 * Sincroniza el catálogo con la fuente externa (ADR 0003). La usan el
 * endpoint, el cron y el arranque.
 */
@Injectable()
export class MoviesSyncService {
  private readonly logger = new Logger(MoviesSyncService.name);
  private running = false;

  constructor(
    private readonly source: MoviesSource,
    private readonly repository: MoviesSyncRepository,
    private readonly cache: MoviesCache,
  ) {}

  get isRunning(): boolean {
    return this.running;
  }

  async sync(trigger: SyncTrigger): Promise<SyncSummary> {
    // Una sola instancia: alcanza con un flag en memoria.
    if (this.running) {
      throw new SyncInProgressError();
    }
    this.running = true;
    const startedAt = Date.now();
    try {
      // La llamada a la fuente va fuera de la transacción: no se retiene una
      // conexión de la base mientras se espera a un tercero.
      const external = await this.source.fetchAll();
      const existing = await this.repository.findAllSynced();
      const plan = computeSyncPlan(external, existing);
      await this.repository.apply(plan);

      await this.cache.refresh().catch((error: unknown) =>
        this.logger.error(
          'Sincronización aplicada, pero falló la recarga de la caché',
          {
            error: error instanceof Error ? error.message : String(error),
          },
        ),
      );

      this.logger.log('Sincronización completada', {
        trigger,
        durationMs: Date.now() - startedAt,
        ...plan.summary,
      });
      return plan.summary;
    } finally {
      this.running = false;
    }
  }
}
