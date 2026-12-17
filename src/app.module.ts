import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { AuthorizationModule } from './authorization/authorization.module.js';
import { PermissionsGuard } from './authorization/permissions.guard.js';
import { AppConfigService } from './config/app-config.service.js';
import { AppConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { EasterEggsModule } from './easter-eggs/easter-eggs.module.js';
import { HealthModule } from './health/health.module.js';
import { HolonetModule } from './holonet/holonet.module.js';
import { MoviesModule } from './movies/movies.module.js';
import { MoviesSyncModule } from './movies-sync/movies-sync.module.js';

@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    ScheduleModule.forRoot(),
    ThrottlerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        throttlers: [
          {
            ttl: config.get('THROTTLE_TTL_MS'),
            limit: config.get('THROTTLE_LIMIT'),
          },
        ],
      }),
    }),
    AuthorizationModule,
    AuthModule,
    MoviesModule,
    MoviesSyncModule,
    HealthModule,
    HolonetModule,
    EasterEggsModule,
  ],
  providers: [
    // Guards globales, en este orden: rate limit → autenticación → permisos.
    // Registrados con useExisting para poder reemplazarlos en los tests.
    ThrottlerGuard,
    { provide: APP_GUARD, useExisting: ThrottlerGuard },
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
    { provide: APP_GUARD, useExisting: PermissionsGuard },
  ],
})
export class AppModule {}
