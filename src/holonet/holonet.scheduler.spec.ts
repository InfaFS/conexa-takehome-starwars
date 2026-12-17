import { Logger } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { HolonetScheduler } from './holonet.scheduler.js';
import { CHANNELS } from './transmissions.js';

describe('HolonetScheduler', () => {
  let registry: SchedulerRegistry;

  beforeEach(() => {
    registry = new SchedulerRegistry();
  });

  afterEach(() => {
    for (const job of registry.getCronJobs().values()) void job.stop();
    vi.restoreAllMocks();
  });

  it('registra un cron por era y transmite al arrancar', () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    new HolonetScheduler(registry).onApplicationBootstrap();
    expect([...registry.getCronJobs().keys()].sort()).toEqual([
      'holonet:disney-era',
      'holonet:original-trilogy',
      'holonet:prequels',
    ]);
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^\[Disney era\] /));
  });

  it('elige la transmisión con el random recibido', () => {
    const scheduler = new HolonetScheduler(registry);
    const { lines } = CHANNELS.prequels;
    expect(scheduler.broadcast('prequels', () => 0)).toBe(
      `[Prequels] ${lines[0]}`,
    );
    expect(scheduler.broadcast('prequels', () => 0.999)).toBe(
      `[Prequels] ${lines.at(-1)}`,
    );
  });
});
