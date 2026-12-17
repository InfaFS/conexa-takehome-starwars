import {
  ForbiddenException,
  ServiceUnavailableException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AUTHENTICATED_ONLY_KEY,
  IS_PUBLIC_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from './access.decorators.js';
import { PermissionsGuard } from './permissions.guard.js';
import type { PermissionsProvider } from './permissions.provider.js';

const user = {
  id: 'u1',
  email: 'luke@rebellion.org',
  roleId: 'role-regular',
  roleName: 'REGULAR',
};

function contextWith(
  metadata: Record<string, unknown>,
  requestUser: unknown = user,
) {
  const handler = () => undefined;
  class TestController {}
  for (const [key, value] of Object.entries(metadata)) {
    Reflect.defineMetadata(key, value, handler);
  }
  const request = { user: requestUser };
  return {
    getHandler: () => handler,
    getClass: () => TestController,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('PermissionsGuard', () => {
  const provider = { getPermissionsForRole: vi.fn() };
  const guard = new PermissionsGuard(
    new Reflector(),
    provider as unknown as PermissionsProvider,
  );

  beforeEach(() => {
    provider.getPermissionsForRole.mockReset();
    provider.getPermissionsForRole.mockResolvedValue(
      new Set(['movies:list', 'movies:read']),
    );
  });

  it('deja pasar las rutas públicas sin consultar permisos', async () => {
    await expect(
      guard.canActivate(contextWith({ [IS_PUBLIC_KEY]: true }, null)),
    ).resolves.toBe(true);
    expect(provider.getPermissionsForRole).not.toHaveBeenCalled();
  });

  it('permite el acceso cuando el rol tiene todos los permisos requeridos', async () => {
    const context = contextWith({
      [REQUIRED_PERMISSIONS_KEY]: ['movies:list', 'movies:read'],
    });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(provider.getPermissionsForRole).toHaveBeenCalledWith('role-regular');
  });

  it('deja los permisos resueltos en el request para el handler', async () => {
    const context = contextWith({
      [REQUIRED_PERMISSIONS_KEY]: ['movies:list'],
    });
    await guard.canActivate(context);
    const request = context
      .switchToHttp()
      .getRequest<{ permissions?: ReadonlySet<string> }>();
    expect(request.permissions).toEqual(
      new Set(['movies:list', 'movies:read']),
    );
  });

  it('responde 403 si falta algún permiso', async () => {
    const context = contextWith({
      [REQUIRED_PERMISSIONS_KEY]: ['movies:read', 'movies:create'],
    });
    await expect(guard.canActivate(context)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('es cerrado por defecto: una ruta sin permisos declarados responde 403', async () => {
    await expect(guard.canActivate(contextWith({}))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('permite las rutas marcadas como @AuthenticatedOnly()', async () => {
    await expect(
      guard.canActivate(contextWith({ [AUTHENTICATED_ONLY_KEY]: true })),
    ).resolves.toBe(true);
  });

  it('responde 403 si no hay usuario en el request', async () => {
    const context = contextWith(
      { [REQUIRED_PERMISSIONS_KEY]: ['movies:list'] },
      null,
    );
    await expect(guard.canActivate(context)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('falla cerrado (503) si no se pueden cargar los permisos', async () => {
    provider.getPermissionsForRole.mockRejectedValue(new Error('db caída'));
    const context = contextWith({
      [REQUIRED_PERMISSIONS_KEY]: ['movies:list'],
    });
    await expect(guard.canActivate(context)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
