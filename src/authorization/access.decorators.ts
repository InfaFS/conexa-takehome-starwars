import {
  type ExecutionContext,
  SetMetadata,
  applyDecorators,
  createParamDecorator,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Permission } from './permissions.js';

export const IS_PUBLIC_KEY = 'auth:isPublic';
export const AUTHENTICATED_ONLY_KEY = 'auth:authenticatedOnly';
export const REQUIRED_PERMISSIONS_KEY = 'auth:requiredPermissions';

/** Abre una ruta sin autenticación. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Cualquier usuario autenticado puede acceder, sin permisos específicos. */
export const AuthenticatedOnly = () =>
  applyDecorators(
    SetMetadata(AUTHENTICATED_ONLY_KEY, true),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'Falta el token o es inválido' }),
  );

/** Exige que el rol del usuario tenga todos los permisos indicados. */
export const RequirePermissions = (...permissions: Permission[]) =>
  applyDecorators(
    SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'Falta el token o es inválido' }),
    ApiForbiddenResponse({
      description: `El rol del usuario no tiene el permiso: ${permissions.join(', ')}`,
    }),
  );

/**
 * Permisos del rol del usuario, ya resueltos por el PermissionsGuard. Solo
 * están en rutas con `@RequirePermissions()`; en el resto es un set vacío.
 */
export const CurrentPermissions = createParamDecorator(
  (_data: unknown, context: ExecutionContext): ReadonlySet<string> =>
    context.switchToHttp().getRequest<{ permissions?: ReadonlySet<string> }>()
      .permissions ?? new Set<string>(),
);
