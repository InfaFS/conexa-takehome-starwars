import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { AppConfigService } from '../config/app-config.service.js';
import { UsersModule } from '../users/users.module.js';
import { AdminSeeder } from './admin.seeder.js';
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

/** Datos iniciales que dependen de la aplicación (el usuario admin). */
@Module({
  imports: [UsersModule, AuthorizationModule, AuthModule],
  providers: [AdminSeeder],
})
export class SeedModule {}
