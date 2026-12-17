import {
  ServiceUnavailableException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { UserAuthCache } from './user-auth.cache.js';
import { IS_PUBLIC_KEY } from '../authorization/access.decorators.js';
import { JwtAuthGuard, extractBearerToken } from './jwt-auth.guard.js';

const SECRET = 'a-very-long-secret-for-tests-only-0123456789';
const user = {
  id: 'u1',
  email: 'luke@rebellion.org',
  roleId: 'r1',
  roleName: 'REGULAR',
};

function contextWith(authorization: string | undefined, isPublic = false) {
  const handler = () => undefined;
  if (isPublic) Reflect.defineMetadata(IS_PUBLIC_KEY, true, handler);
  const request: Record<string, unknown> = { headers: { authorization } };
  const context = {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
}

describe('JwtAuthGuard', () => {
  const jwt = new JwtService({ secret: SECRET });
  const users = { get: vi.fn() };
  const guard = new JwtAuthGuard(
    new Reflector(),
    jwt,
    users as unknown as UserAuthCache,
  );

  beforeEach(() => {
    users.get.mockReset();
    users.get.mockResolvedValue(user);
  });

  it('deja pasar las rutas públicas sin token', async () => {
    const { context } = contextWith(undefined, true);
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('responde 401 sin token', async () => {
    const { context } = contextWith(undefined);
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('responde 401 con un token firmado con otro secreto', async () => {
    const forged = await new JwtService({
      secret: 'otro-secreto-de-mas-de-32-caracteres!!',
    }).signAsync({ sub: 'u1' });
    const { context } = contextWith(`Bearer ${forged}`);
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('responde 401 con un token vencido', async () => {
    const expired = await jwt.signAsync({ sub: 'u1' }, { expiresIn: -10 });
    const { context } = contextWith(`Bearer ${expired}`);
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('carga el usuario actual y lo deja en el request', async () => {
    const token = await jwt.signAsync({ sub: 'u1' });
    const { context, request } = contextWith(`Bearer ${token}`);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(users.get).toHaveBeenCalledWith('u1');
    expect(request.user).toEqual(user);
  });

  it('responde 401 si el usuario del token ya no existe', async () => {
    users.get.mockResolvedValue(null);
    const token = await jwt.signAsync({ sub: 'u1' });
    await expect(
      guard.canActivate(contextWith(`Bearer ${token}`).context),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('responde 503 si no puede cargar el usuario', async () => {
    users.get.mockRejectedValue(new Error('db caída'));
    const token = await jwt.signAsync({ sub: 'u1' });
    await expect(
      guard.canActivate(contextWith(`Bearer ${token}`).context),
    ).rejects.toThrow(ServiceUnavailableException);
  });
});

describe('extractBearerToken', () => {
  it('extrae el token de un header Bearer (sin importar mayúsculas)', () => {
    expect(extractBearerToken('bearer abc')).toBe('abc');
  });

  it('devuelve null sin header, con otro esquema o sin token', () => {
    expect(extractBearerToken(undefined)).toBeNull();
    expect(extractBearerToken('Basic abc')).toBeNull();
    expect(extractBearerToken('Bearer')).toBeNull();
  });
});
