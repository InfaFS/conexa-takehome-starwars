import { Injectable } from '@nestjs/common';
import type { Role } from '../authorization/permissions.js';
import { RolesRepository } from '../authorization/roles.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import { PasswordHasher } from './password-hasher.js';

/**
 * Crea usuarios iniciales de forma idempotente: si el email ya existe no lo
 * toca (ni siquiera la contraseña). Lo usan el seed del admin y el de los
 * usuarios del easter egg (ADR 0005).
 */
@Injectable()
export class UserSeeder {
  constructor(
    private readonly users: UsersRepository,
    private readonly roles: RolesRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  /** Devuelve `true` si lo creó y `false` si ya existía. */
  async ensureUser(
    email: string,
    password: string,
    role: Role,
  ): Promise<boolean> {
    if (await this.users.existsByEmail(email)) return false;
    const found = await this.roles.findByName(role);
    if (!found) {
      throw new Error(
        `No existe el rol ${role}: ¿se aplicaron las migraciones?`,
      );
    }
    try {
      await this.users.create(email, await this.hasher.hash(password), found);
      return true;
    } catch (error) {
      // Otro proceso lo creó en paralelo: no es un error.
      if (await this.users.existsByEmail(email)) return false;
      throw error;
    }
  }
}
