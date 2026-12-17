import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { InitialSchema1734400000000 } from './migrations/1734400000000-initial-schema.js';
import { SeedRolesAndPermissions1734400000001 } from './migrations/1734400000001-seed-roles-and-permissions.js';
import { AddSyncMetadataPermission1734400000002 } from './migrations/1734400000002-add-sync-metadata-permission.js';
import { AddForceRoles1734400000003 } from './migrations/1734400000003-add-force-roles.js';

/** Listadas explícitamente: funcionan igual compiladas y desde el código fuente (tests). */
export const migrations = [
  InitialSchema1734400000000,
  SeedRolesAndPermissions1734400000001,
  AddSyncMetadataPermission1734400000002,
  AddForceRoles1734400000003,
];

export function buildDataSourceOptions(
  url: string,
  dropSchema = false,
): TypeOrmModuleOptions {
  return {
    type: 'postgres',
    url,
    // Cada módulo registra sus entidades con TypeOrmModule.forFeature():
    // la capa de base de datos no necesita conocer el dominio.
    autoLoadEntities: true,
    migrations,
    migrationsRun: true,
    synchronize: false,
    dropSchema,
  };
}
