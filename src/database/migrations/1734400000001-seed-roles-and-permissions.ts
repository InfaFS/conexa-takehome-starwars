import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Datos de referencia: roles, catálogo de permisos y asignación inicial.
 *
 * Siguiendo la consigna al pie de la letra, el detalle de una película
 * (`movies:read`) es solo para usuarios regulares: ADMIN no lo tiene. Como los
 * permisos viven en la base, se puede cambiar en runtime (ver README).
 */
export class SeedRolesAndPermissions1734400000001 implements MigrationInterface {
  name = 'SeedRolesAndPermissions1734400000001';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO roles (name, description, is_default) VALUES
        ('ADMIN',   'Administrador: gestiona el catálogo de películas', false),
        ('REGULAR', 'Usuario regular: consulta películas',              true)`);

    await queryRunner.query(`
      INSERT INTO permissions (code, description) VALUES
        ('movies:list',   'Listar películas'),
        ('movies:read',   'Ver el detalle de una película'),
        ('movies:create', 'Crear películas'),
        ('movies:update', 'Actualizar películas'),
        ('movies:delete', 'Eliminar películas'),
        ('movies:sync',   'Sincronizar películas con SWAPI')`);

    await queryRunner.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM roles r
      JOIN permissions p ON (
        (r.name = 'REGULAR' AND p.code IN ('movies:list', 'movies:read'))
        OR
        (r.name = 'ADMIN' AND p.code IN ('movies:list', 'movies:create', 'movies:update', 'movies:delete', 'movies:sync'))
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM role_permissions`);
    await queryRunner.query(`DELETE FROM permissions`);
    await queryRunner.query(`DELETE FROM roles`);
  }
}
