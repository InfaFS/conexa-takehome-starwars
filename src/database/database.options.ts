import type { DataSourceOptions } from 'typeorm';
import { PermissionEntity } from '../authorization/permission.entity.js';
import { RoleEntity } from '../authorization/role.entity.js';
import { MovieEntity } from '../movies/movie.entity.js';
import { UserEntity } from '../users/user.entity.js';
import { InitialSchema1734400000000 } from './migrations/1734400000000-initial-schema.js';
import { SeedRolesAndPermissions1734400000001 } from './migrations/1734400000001-seed-roles-and-permissions.js';

export const entities = [UserEntity, RoleEntity, PermissionEntity, MovieEntity];

/** Listadas explícitamente: funcionan igual compiladas y desde el código fuente (tests). */
export const migrations = [
  InitialSchema1734400000000,
  SeedRolesAndPermissions1734400000001,
];

export function buildDataSourceOptions(
  url: string,
  dropSchema = false,
): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities,
    migrations,
    migrationsRun: true,
    synchronize: false,
    dropSchema,
  };
}
