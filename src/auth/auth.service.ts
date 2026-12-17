import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PermissionsProvider } from '../authorization/permissions.provider.js';
import { RolesRepository } from '../authorization/roles.repository.js';
import { PasswordHasher } from '../common/security/password-hasher.js';
import { AppConfigService } from '../config/app-config.service.js';
import { UsersRepository } from '../users/users.repository.js';
import type { AuthenticatedUser } from './authenticated-user.js';
import type {
  MeResponseDto,
  SignupResponseDto,
  TokenResponseDto,
} from './dto/auth-responses.dto.js';

export interface JwtPayload {
  sub: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly roles: RolesRepository,
    private readonly permissions: PermissionsProvider,
    private readonly hasher: PasswordHasher,
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  /** Registra un usuario con el rol por defecto (REGULAR). Nadie puede registrarse como admin. */
  async signup(email: string, password: string): Promise<SignupResponseDto> {
    const role = await this.roles.findDefault();
    if (!role) {
      throw new InternalServerErrorException(
        'No hay un rol por defecto configurado',
      );
    }
    const user = await this.users.create(
      email,
      await this.hasher.hash(password),
      role.id,
    );
    return {
      id: user.id,
      email: user.email,
      role: user.roleName,
      createdAt: user.createdAt,
    };
  }

  /**
   * Email inexistente y contraseña incorrecta responden igual y tardan lo
   * mismo: la contraseña se verifica siempre (contra un hash ficticio si no
   * hay usuario), así que no se puede averiguar qué emails están registrados.
   */
  async login(email: string, password: string): Promise<TokenResponseDto> {
    const found = await this.users.findCredentialsByEmail(email);
    const valid = await this.hasher.verify(password, found?.passwordHash);
    if (!valid || !found) {
      throw new UnauthorizedException('Email o contraseña incorrectos');
    }
    // El token lleva solo el sub: rol y permisos se resuelven en cada request (ADR 0002).
    const payload: JwtPayload = { sub: found.user.id };
    return {
      accessToken: await this.jwt.signAsync(payload),
      tokenType: 'Bearer',
      expiresIn: this.config.get('JWT_EXPIRES_IN'),
    };
  }

  async me(user: AuthenticatedUser): Promise<MeResponseDto> {
    const permissions = await this.permissions.getPermissionsForRole(
      user.roleId,
    );
    return {
      id: user.id,
      email: user.email,
      role: user.roleName,
      permissions: [...permissions].sort(),
    };
  }
}
