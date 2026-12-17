import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Permiso para ver los metadatos de sincronización (`externalId`,
 * `syncLocked`) en el listado de películas. Se asigna a ADMIN, que gestiona
 * la sincronización.
 */
export class AddSyncMetadataPermission1734400000002 implements MigrationInterface {
  name = 'AddSyncMetadataPermission1734400000002';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO permissions (code, description)
      VALUES ('movies:sync-metadata', 'Ver los metadatos de sincronización (externalId, syncLocked) en el listado')`);
    await queryRunner.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM roles r, permissions p
      WHERE r.name = 'ADMIN' AND p.code = 'movies:sync-metadata'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // role_permissions se borra en cascada.
    await queryRunner.query(
      `DELETE FROM permissions WHERE code = 'movies:sync-metadata'`,
    );
  }
}
