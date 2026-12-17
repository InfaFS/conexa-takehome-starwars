import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { UserSeeder } from '../auth/user-seeder.js';
import { FORCE_USERS } from './factions.js';

/** Crea los usuarios Jedi y Sith del easter egg (idempotente). */
@Injectable()
export class ForceUsersSeeder implements OnApplicationBootstrap {
  private readonly logger = new Logger(ForceUsersSeeder.name);

  constructor(private readonly seeder: UserSeeder) {}

  async onApplicationBootstrap(): Promise<void> {
    for (const { email, password, role } of FORCE_USERS) {
      if (await this.seeder.ensureUser(email, password, role)) {
        this.logger.log(`Se unió a la orden ${role}: ${email}`);
      }
    }
  }
}
