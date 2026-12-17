import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { AppConfigService } from '../config/app-config.service.js';
import {
  MoviesSyncService,
  SyncInProgressError,
  type SyncTrigger,
} from './movies-sync.service.js';

/**
 * Disparadores automáticos de la sincronización: cron configurable
 * (`SYNC_CRON`, `SYNC_CRON_ENABLED`) y, opcionalmente, una ejecución al
 * arrancar (`SYNC_ON_STARTUP`). Los errores se loguean: nunca tiran la app.
 */
@Injectable()
export class MoviesSyncScheduler implements OnApplicationBootstrap {
  static readonly JOB_NAME = 'movies-sync';
  private readonly logger = new Logger(MoviesSyncScheduler.name);

  constructor(
    private readonly sync: MoviesSyncService,
    private readonly registry: SchedulerRegistry,
    private readonly config: AppConfigService,
  ) {}

  onApplicationBootstrap(): void {
    if (this.config.get('SYNC_CRON_ENABLED')) {
      const expression = this.config.get('SYNC_CRON');
      const job = CronJob.from({
        cronTime: expression,
        onTick: () => this.run('cron'),
        timeZone: 'UTC',
      });
      this.registry.addCronJob(MoviesSyncScheduler.JOB_NAME, job);
      job.start();
      this.logger.log(`Sincronización programada: "${expression}" (UTC)`);
    }

    if (this.config.get('SYNC_ON_STARTUP')) {
      // En segundo plano: el arranque no espera a SWAPI.
      setImmediate(() => void this.run('startup'));
    }
  }

  async run(trigger: SyncTrigger): Promise<void> {
    try {
      await this.sync.sync(trigger);
    } catch (error) {
      if (error instanceof SyncInProgressError) {
        this.logger.warn(
          `Sincronización (${trigger}) omitida: ya hay una en curso`,
        );
        return;
      }
      this.logger.error(`Falló la sincronización (${trigger})`, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
