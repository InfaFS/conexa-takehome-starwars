import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PermissionEntity } from './permission.entity.js';
import { PermissionsGuard } from './permissions.guard.js';
import { PermissionsProvider } from './permissions.provider.js';
import { RoleEntity } from './role.entity.js';
import { RolePermissionsCache } from './role-permissions.cache.js';
import { RolesRepository } from './roles.repository.js';

@Module({
  imports: [TypeOrmModule.forFeature([RoleEntity, PermissionEntity])],
  providers: [
    RolesRepository,
    RolePermissionsCache,
    { provide: PermissionsProvider, useExisting: RolePermissionsCache },
    PermissionsGuard,
  ],
  exports: [RolesRepository, PermissionsProvider, PermissionsGuard],
})
export class AuthorizationModule {}
