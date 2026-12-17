import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { CHANNELS, type Era } from './transmissions.js';

/**
 * Easter egg: un cron por era de la saga que loguea una transmisión al azar
 * con el contexto `HoloNet`. Al arrancar emite una, para verla sin esperar.
 */
@Injectable()
export class HolonetScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger('HoloNet');

  constructor(private readonly registry: SchedulerRegistry) {}

  onApplicationBootstrap(): void {
    for (const era of Object.keys(CHANNELS) as Era[]) {
      const job = CronJob.from({
        cronTime: CHANNELS[era].cron,
        onTick: () => {
          this.broadcast(era);
        },
        timeZone: 'UTC',
      });
      this.registry.addCronJob(`holonet:${era}`, job);
      job.start();
    }
    this.broadcast('disney-era');
  }

  /** `random` en [0, 1): se recibe como parámetro para que los tests sean deterministas. */
  broadcast(era: Era, random: () => number = Math.random): string {
    const { label, lines } = CHANNELS[era];
    const message = `[${label}] ${lines[Math.floor(random() * lines.length)]}`;
    this.logger.log(message);
    return message;
  }
}
