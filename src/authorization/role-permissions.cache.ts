import { Injectable } from '@nestjs/common';
import { SnapshotCache } from '../common/cache/snapshot-cache.js';
import { AppConfigService } from '../config/app-config.service.js';
import { PermissionsProvider } from './permissions.provider.js';
import { RolesRepository } from './roles.repository.js';

/**
 * Permisos por rol, leídos de la base y cacheados en memoria (ADR 0002).
 * Sin stale-while-revalidate y fail closed: si el snapshot venció, se espera
 * la recarga; si la recarga falla, el error se propaga y no se autoriza con
 * datos vencidos.
 */
@Injectable()
export class RolePermissionsCache extends PermissionsProvider {
  private readonly cache: SnapshotCache<string, Set<string>>;

  constructor(roles: RolesRepository, config: AppConfigService) {
    super();
    this.cache = new SnapshotCache({
      name: 'role-permissions',
      ttlMs: config.get('AUTH_CACHE_TTL') * 1000,
      loader: () => roles.loadRolePermissions(),
      staleWhileRevalidate: false,
      clone: (permissions) => new Set(permissions),
    });
  }

  async getPermissionsForRole(roleId: string): Promise<ReadonlySet<string>> {
    return (await this.cache.get(roleId)) ?? new Set();
  }
}
