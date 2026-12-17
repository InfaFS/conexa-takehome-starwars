import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { RoleEntity } from './role.entity.js';

@Injectable()
export class RolesRepository {
  constructor(
    @InjectRepository(RoleEntity)
    private readonly roles: Repository<RoleEntity>,
  ) {}

  /**
   * Permisos de todos los roles en una sola query
   * (roles ⟕ role_permissions ⟕ permissions). Incluye roles sin permisos.
   */
  async loadRolePermissions(): Promise<Map<string, Set<string>>> {
    const rows: { role_id: string; code: string | null }[] = await this.roles
      .createQueryBuilder('role')
      .leftJoin('role.permissions', 'permission')
      .select('role.id', 'role_id')
      .addSelect('permission.code', 'code')
      .getRawMany();

    const map = new Map<string, Set<string>>();
    for (const { role_id, code } of rows) {
      const permissions = map.get(role_id) ?? new Set<string>();
      if (code) permissions.add(code);
      map.set(role_id, permissions);
    }
    return map;
  }

  findDefault(): Promise<RoleEntity | null> {
    return this.roles.findOne({ where: { isDefault: true } });
  }

  findByName(name: string): Promise<RoleEntity | null> {
    return this.roles.findOne({ where: { name } });
  }
}
