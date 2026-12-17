import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Easter egg (ADR 0005): roles JEDI y SITH. Leen como un REGULAR y, además,
 * tienen el permiso de comentarios de su facción, que es lo que mira el
 * interceptor (no el nombre del rol).
 */
export class AddForceRoles1734400000003 implements MigrationInterface {
  name = 'AddForceRoles1734400000003';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO roles (name, description, is_default) VALUES
        ('JEDI', 'Easter egg: lee la saga con comentarios Jedi', false),
        ('SITH', 'Easter egg: lee la saga con comentarios Sith', false)`);
    await queryRunner.query(`
      INSERT INTO permissions (code, description) VALUES
        ('movies:jedi-commentary', 'Easter egg: listado y detalle con comentarios Jedi'),
        ('movies:sith-commentary', 'Easter egg: listado y detalle con comentarios Sith')`);
    await queryRunner.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM roles r
      JOIN permissions p ON (
        (r.name IN ('JEDI', 'SITH') AND p.code IN ('movies:list', 'movies:read'))
        OR (r.name = 'JEDI' AND p.code = 'movies:jedi-commentary')
        OR (r.name = 'SITH' AND p.code = 'movies:sith-commentary')
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // role_permissions se borra en cascada. Antes hay que reasignar o borrar
    // a los usuarios con estos roles (users.role_id es RESTRICT).
    await queryRunner.query(
      `DELETE FROM permissions WHERE code IN ('movies:jedi-commentary', 'movies:sith-commentary')`,
    );
    await queryRunner.query(`DELETE FROM roles WHERE name IN ('JEDI', 'SITH')`);
  }
}
