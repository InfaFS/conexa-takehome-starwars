import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Role } from '../authorization/permissions.js';
import { AppConfigService } from '../config/app-config.service.js';
import { UserSeeder } from './user-seeder.js';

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
    private readonly seeder: UserSeeder,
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
    if (await this.seeder.ensureUser(email, password, Role.Admin)) {
      this.logger.log(`Usuario administrador creado: ${email}`);
    }
  }
}
