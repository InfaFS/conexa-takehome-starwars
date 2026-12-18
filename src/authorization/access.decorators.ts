import {
  type ExecutionContext,
  HttpStatus,
  SetMetadata,
  applyDecorators,
  createParamDecorator,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ApiErrorResponse } from '../common/swagger/api-error-response.js';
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
    ...authErrorResponses('/auth/me'),
  );

/** Exige que el rol del usuario tenga todos los permisos indicados. */
export const RequirePermissions = (...permissions: Permission[]) =>
  applyDecorators(
    SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions),
    ApiBearerAuth(),
    ...authErrorResponses('/movies'),
    ApiErrorResponse({
      status: HttpStatus.FORBIDDEN,
      description: `El rol del usuario no tiene el permiso: ${permissions.join(', ')}`,
      message: 'Acceso denegado',
      path: '/movies',
    }),
  );

/** Errores comunes a toda ruta autenticada (los emiten los guards globales). */
function authErrorResponses(path: string) {
  return [
    ApiErrorResponse({
      status: HttpStatus.UNAUTHORIZED,
      description:
        'Falta el token, o es inválido o está vencido. Mensajes: "Falta el token de acceso" o "Token inválido o vencido".',
      message: 'Token inválido o vencido',
      path,
    }),
    ApiErrorResponse({
      status: HttpStatus.TOO_MANY_REQUESTS,
      description: 'Se superó el límite de requests por minuto (por IP)',
      message: 'ThrottlerException: Too Many Requests',
      path,
    }),
    ApiErrorResponse({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      description:
        'No se pudo verificar la autenticación o la autorización (la base no responde): se deniega por seguridad',
      message: 'No se pudo verificar la autorización',
      path,
    }),
  ];
}

/**
 * Permisos del rol del usuario, ya resueltos por el PermissionsGuard. Solo
 * están en rutas con `@RequirePermissions()`; en el resto es un set vacío.
 */
export const CurrentPermissions = createParamDecorator(
  (_data: unknown, context: ExecutionContext): ReadonlySet<string> =>
    context.switchToHttp().getRequest<{ permissions?: ReadonlySet<string> }>()
      .permissions ?? new Set<string>(),
);
