import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuthModule } from '../auth/auth.module.js';
import { ForceCommentaryInterceptor } from './force-commentary.interceptor.js';
import { ForceUsersSeeder } from './force-users.seeder.js';

/** Easter egg (ADR 0005). Quitar este módulo de AppModule lo elimina por completo. */
@Module({
  imports: [AuthModule],
  providers: [
    ForceUsersSeeder,
    { provide: APP_INTERCEPTOR, useClass: ForceCommentaryInterceptor },
  ],
})
export class EasterEggsModule {}
