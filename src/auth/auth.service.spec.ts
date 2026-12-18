import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { PermissionsProvider } from '../authorization/permissions.provider.js';
import { RolesRepository } from '../authorization/roles.repository.js';
import { PasswordHasher } from './password-hasher.js';
import { AppConfigService } from '../config/app-config.service.js';
import { UsersRepository } from '../users/users.repository.js';
import { AuthService } from './auth.service.js';

const SECRET = 'a-very-long-secret-for-tests-only-0123456789';
const luke = {
  id: 'u1',
  email: 'luke@rebellion.org',
  roleId: 'r-regular',
  roleName: 'REGULAR',
};

describe('AuthService', () => {
  const users = { create: vi.fn(), findCredentialsByEmail: vi.fn() };
  const roles = { findByName: vi.fn() };
  const permissions = { getPermissionsForRole: vi.fn() };
  const hasher = { hash: vi.fn(), verify: vi.fn() };
  const jwt = new JwtService({ secret: SECRET });
  let service: AuthService;

  beforeEach(async () => {
    vi.resetAllMocks();
    hasher.hash.mockResolvedValue('scrypt$hash');
    roles.findByName.mockResolvedValue({ id: 'r-regular', name: 'REGULAR' });
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersRepository, useValue: users },
        { provide: RolesRepository, useValue: roles },
        { provide: PermissionsProvider, useValue: permissions },
        { provide: PasswordHasher, useValue: hasher },
        { provide: JwtService, useValue: jwt },
        { provide: AppConfigService, useValue: { get: () => '1h' } },
      ],
    }).compile();
    service = moduleRef.get(AuthService);
  });

  describe('signup', () => {
    it('crea el usuario con el rol REGULAR y la contraseña hasheada', async () => {
      users.create.mockResolvedValue({ ...luke, createdAt: new Date(0) });
      const result = await service.signup('luke@rebellion.org', 'MayTheForce1');
      expect(roles.findByName).toHaveBeenCalledWith('REGULAR');
      expect(users.create).toHaveBeenCalledWith(
        'luke@rebellion.org',
        'scrypt$hash',
        { id: 'r-regular', name: 'REGULAR' },
      );
      expect(result).toEqual({
        id: 'u1',
        email: luke.email,
        role: 'REGULAR',
        createdAt: new Date(0),
      });
      expect(result).not.toHaveProperty('passwordHash');
    });

    it('propaga el conflicto de email duplicado', async () => {
      users.create.mockRejectedValue(new ConflictException());
      await expect(
        service.signup('luke@rebellion.org', 'MayTheForce1'),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('emite un JWT que lleva solo el sub', async () => {
      users.findCredentialsByEmail.mockResolvedValue({
        user: luke,
        passwordHash: 'h',
      });
      hasher.verify.mockResolvedValue(true);
      const { accessToken, tokenType } = await service.login(
        luke.email,
        'MayTheForce1',
      );
      const payload = await jwt.verifyAsync(accessToken);
      expect(tokenType).toBe('Bearer');
      expect(payload.sub).toBe('u1');
      expect(payload).not.toHaveProperty('role');
    });

    it('con contraseña incorrecta responde 401', async () => {
      users.findCredentialsByEmail.mockResolvedValue({
        user: luke,
        passwordHash: 'h',
      });
      hasher.verify.mockResolvedValue(false);
      await expect(service.login(luke.email, 'mal')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('con email inexistente verifica igual (contra el hash ficticio) y responde el mismo 401', async () => {
      users.findCredentialsByEmail.mockResolvedValue(null);
      hasher.verify.mockResolvedValue(false);
      await expect(service.login('nadie@x.com', 'algo')).rejects.toThrow(
        'Email o contraseña incorrectos',
      );
      expect(hasher.verify).toHaveBeenCalledWith('algo', undefined);
    });
  });

  it('me devuelve el rol y los permisos ordenados', async () => {
    permissions.getPermissionsForRole.mockResolvedValue(
      new Set(['movies:read', 'movies:list']),
    );
    expect(await service.me(luke)).toEqual({
      id: 'u1',
      email: luke.email,
      role: 'REGULAR',
      permissions: ['movies:list', 'movies:read'],
    });
  });
});
