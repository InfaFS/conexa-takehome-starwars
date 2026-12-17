import { Module } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module.js';
import { PermissionEntity } from './permission.entity.js';
import { PermissionsGuard } from './permissions.guard.js';
import { PermissionsProvider } from './permissions.provider.js';
import { RoleEntity } from './role.entity.js';
import { RolePermissionsCache } from './role-permissions.cache.js';
import { RolesRepository } from './roles.repository.js';
import { UserAuthCache } from './user-auth.cache.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([RoleEntity, PermissionEntity]),
    CacheModule.register(),
    UsersModule,
  ],
  providers: [
    RolesRepository,
    RolePermissionsCache,
    { provide: PermissionsProvider, useExisting: RolePermissionsCache },
    UserAuthCache,
    PermissionsGuard,
  ],
  exports: [
    RolesRepository,
    PermissionsProvider,
    UserAuthCache,
    PermissionsGuard,
  ],
})
export class AuthorizationModule {}
