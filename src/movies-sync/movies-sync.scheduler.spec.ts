import { SchedulerRegistry } from '@nestjs/schedule';
import type { AppConfigService } from '../config/app-config.service.js';
import { MoviesSyncScheduler } from './movies-sync.scheduler.js';
import {
  type MoviesSyncService,
  SyncInProgressError,
} from './movies-sync.service.js';

const config = (values: Record<string, unknown>) =>
  ({ get: (key: string) => values[key] }) as unknown as AppConfigService;

describe('MoviesSyncScheduler', () => {
  const service = { sync: vi.fn() };
  let registry: SchedulerRegistry;

  beforeEach(() => {
    service.sync.mockReset();
    registry = new SchedulerRegistry();
  });

  afterEach(() => {
    for (const job of registry.getCronJobs().values()) void job.stop();
  });

  it('registra el cron con la expresión configurada', () => {
    const scheduler = new MoviesSyncScheduler(
      service as unknown as MoviesSyncService,
      registry,
      config({
        SYNC_CRON_ENABLED: true,
        SYNC_CRON: '0 3 * * *',
        SYNC_ON_STARTUP: false,
      }),
    );
    scheduler.onApplicationBootstrap();
    expect(registry.getCronJob(MoviesSyncScheduler.JOB_NAME)).toBeDefined();
  });

  it('no registra el cron si está desactivado', () => {
    const scheduler = new MoviesSyncScheduler(
      service as unknown as MoviesSyncService,
      registry,
      config({ SYNC_CRON_ENABLED: false, SYNC_ON_STARTUP: false }),
    );
    scheduler.onApplicationBootstrap();
    expect(registry.getCronJobs().size).toBe(0);
  });

  it('una falla de la sincronización se loguea y no se propaga', async () => {
    service.sync.mockRejectedValue(new Error('SWAPI caído'));
    const scheduler = new MoviesSyncScheduler(
      service as unknown as MoviesSyncService,
      registry,
      config({}),
    );
    await expect(scheduler.run('cron')).resolves.toBeUndefined();
  });

  it('si ya hay una sincronización en curso, la omite sin fallar', async () => {
    service.sync.mockRejectedValue(new SyncInProgressError());
    const scheduler = new MoviesSyncScheduler(
      service as unknown as MoviesSyncService,
      registry,
      config({}),
    );
    await expect(scheduler.run('cron')).resolves.toBeUndefined();
  });
});
