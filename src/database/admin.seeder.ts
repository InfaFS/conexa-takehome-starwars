import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Role } from '../authorization/permissions.js';
import { RolesRepository } from '../authorization/roles.repository.js';
import { PasswordHasher } from '../common/security/password-hasher.js';
import { AppConfigService } from '../config/app-config.service.js';
import { UsersRepository } from '../users/users.repository.js';

/**
 * Crea el usuario administrador al arrancar si `ADMIN_EMAIL` y
 * `ADMIN_PASSWORD` están definidas y el usuario no existe. Es idempotente:
 * nunca modifica un usuario existente.
 */
@Injectable()
export class AdminSeeder implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminSeeder.name);

  constructor(
    private readonly config: AppConfigService,
    private readonly users: UsersRepository,
    private readonly roles: RolesRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const email = this.config.get('ADMIN_EMAIL');
    const password = this.config.get('ADMIN_PASSWORD');
    if (!email || !password) {
      this.logger.log(
        'ADMIN_EMAIL/ADMIN_PASSWORD no definidas: no se crea el admin',
      );
      return;
    }
    if (await this.users.existsByEmail(email)) {
      return;
    }
    const role = await this.roles.findByName(Role.Admin);
    if (!role) {
      throw new Error('No existe el rol ADMIN: ¿se aplicaron las migraciones?');
    }
    try {
      await this.users.create(email, await this.hasher.hash(password), role.id);
      this.logger.log(`Usuario administrador creado: ${email}`);
    } catch (error) {
      // Otro proceso lo creó en paralelo: no es un error.
      if (await this.users.existsByEmail(email)) return;
      throw error;
    }
  }
}
