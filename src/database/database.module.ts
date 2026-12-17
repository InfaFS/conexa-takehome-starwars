import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfigService } from '../config/app-config.service.js';
import { buildDataSourceOptions } from './database.options.js';

/** Conexión a Postgres. Las migraciones se aplican al arrancar (una sola instancia, ADR 0004). */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) =>
        buildDataSourceOptions(
          config.get('DATABASE_URL'),
          config.get('DATABASE_DROP_SCHEMA'),
        ),
    }),
  ],
})
export class DatabaseModule {}
