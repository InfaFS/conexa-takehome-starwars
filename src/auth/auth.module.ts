import { CacheModule } from '@nestjs/cache-manager';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { PasswordHasher } from './password-hasher.js';
import { AppConfigService } from '../config/app-config.service.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AdminSeeder } from './admin.seeder.js';
import { UserSeeder } from './user-seeder.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { createUserAuthStore, UserAuthCache } from './user-auth.cache.js';

@Module({
  imports: [
    UsersModule,
    AuthorizationModule,
    CacheModule.registerAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        stores: createUserAuthStore(config.get('AUTH_CACHE_MAX_USERS')),
      }),
    }),
    JwtModule.registerAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        secret: config.get('JWT_SECRET'),
        signOptions: {
          algorithm: 'HS256',
          expiresIn: config.get(
            'JWT_EXPIRES_IN',
          ) as `${number}${'s' | 'm' | 'h' | 'd'}`,
        },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtAuthGuard,
    UserAuthCache,
    PasswordHasher,
    UserSeeder,
    AdminSeeder,
  ],
  exports: [JwtAuthGuard, UserSeeder],
})
export class AuthModule {}
