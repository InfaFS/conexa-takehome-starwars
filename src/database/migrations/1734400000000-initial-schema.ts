import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Esquema inicial (ADR 0001): usuarios, roles, permisos y películas.
 */
export class InitialSchema1734400000000 implements MigrationInterface {
  name = 'InitialSchema1734400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE roles (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name        varchar NOT NULL UNIQUE,
        description varchar NULL,
        is_default  boolean NOT NULL DEFAULT false,
        created_at  timestamptz NOT NULL DEFAULT now(),
        updated_at  timestamptz NOT NULL DEFAULT now()
      )`);
    // Solo un rol puede ser el asignado por defecto en el sign-up.
    await queryRunner.query(
      `CREATE UNIQUE INDEX roles_single_default_idx ON roles (is_default) WHERE is_default`,
    );

    await queryRunner.query(`
      CREATE TABLE permissions (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code        varchar NOT NULL UNIQUE,
        description varchar NOT NULL
      )`);

    await queryRunner.query(`
      CREATE TABLE role_permissions (
        role_id       uuid NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
        permission_id uuid NOT NULL REFERENCES permissions (id) ON DELETE CASCADE,
        PRIMARY KEY (role_id, permission_id)
      )`);
    // La PK compuesta no cubre búsquedas por permission_id (segunda columna).
    await queryRunner.query(
      `CREATE INDEX role_permissions_permission_id_idx ON role_permissions (permission_id)`,
    );

    await queryRunner.query(`
      CREATE TABLE users (
        id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email         varchar NOT NULL,
        password_hash varchar NOT NULL,
        role_id       uuid NOT NULL REFERENCES roles (id) ON DELETE RESTRICT,
        created_at    timestamptz NOT NULL DEFAULT now(),
        updated_at    timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX users_email_lower_idx ON users (LOWER(email))`,
    );
    // Postgres no indexa las FK por sí solo.
    await queryRunner.query(
      `CREATE INDEX users_role_id_idx ON users (role_id)`,
    );

    await queryRunner.query(`
      CREATE TABLE movies (
        id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        external_id   varchar NULL UNIQUE,
        sync_locked   boolean NOT NULL DEFAULT false,
        title         varchar NOT NULL,
        episode_id    int NULL,
        director      varchar NOT NULL,
        producer      varchar NOT NULL,
        release_date  date NOT NULL,
        opening_crawl text NULL,
        created_at    timestamptz NOT NULL DEFAULT now(),
        updated_at    timestamptz NOT NULL DEFAULT now(),
        deleted_at    timestamptz NULL
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE movies`);
    await queryRunner.query(`DROP TABLE users`);
    await queryRunner.query(`DROP TABLE role_permissions`);
    await queryRunner.query(`DROP TABLE permissions`);
    await queryRunner.query(`DROP TABLE roles`);
  }
}
