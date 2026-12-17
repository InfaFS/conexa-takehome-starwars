import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedUser } from '../users/authenticated-user.js';
import {
  AUTHENTICATED_ONLY_KEY,
  IS_PUBLIC_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from './access.decorators.js';
import type { Permission } from './permissions.js';
import { PermissionsProvider } from './permissions.provider.js';

/**
 * Autorización por permisos (ADR 0001). Corre después del guard de
 * autenticación. Cerrado por defecto: una ruta autenticada que no declara
 * `@RequirePermissions()` ni `@AuthenticatedOnly()` responde 403.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly permissions: PermissionsProvider,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true;
    }

    const required = this.reflector.getAllAndOverride<Permission[] | undefined>(
      REQUIRED_PERMISSIONS_KEY,
      targets,
    );
    if (!required?.length) {
      if (
        this.reflector.getAllAndOverride<boolean>(
          AUTHENTICATED_ONLY_KEY,
          targets,
        )
      ) {
        return true;
      }
      this.logger.warn(
        `Ruta sin permisos declarados, acceso denegado: ${context.getClass().name}.${context.getHandler().name}`,
      );
      throw new ForbiddenException('Acceso denegado');
    }

    const request = context.switchToHttp().getRequest<{
      user?: AuthenticatedUser;
      permissions?: ReadonlySet<string>;
    }>();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException('Acceso denegado');
    }

    let granted: ReadonlySet<string>;
    try {
      granted = await this.permissions.getPermissionsForRole(user.roleId);
    } catch (error) {
      this.logger.error('No se pudieron cargar los permisos', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw new ServiceUnavailableException(
        'No se pudo verificar la autorización',
      );
    }

    const missing = required.filter((permission) => !granted.has(permission));
    if (missing.length) {
      throw new ForbiddenException(
        `No tenés permiso para realizar esta acción (${missing.join(', ')})`,
      );
    }
    // Quedan disponibles para el handler (@CurrentPermissions()), por ejemplo
    // para mostrar u ocultar campos según los permisos, sin volver a resolverlos.
    request.permissions = granted;
    return true;
  }
}
