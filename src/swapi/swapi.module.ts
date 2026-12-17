import { Module } from '@nestjs/common';
import { MoviesSource } from '../movies-sync/movies-source.js';
import { AppConfigService } from '../config/app-config.service.js';
import { SwapiClient } from './swapi.client.js';

@Module({
  providers: [
    {
      provide: MoviesSource,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => new SwapiClient(config),
    },
  ],
  exports: [MoviesSource],
})
export class SwapiModule {}
