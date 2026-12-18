import { createCache } from 'cache-manager';
import type { AppConfigService } from '../config/app-config.service.js';
import type { UsersRepository } from '../users/users.repository.js';
import { createUserAuthStore, UserAuthCache } from './user-auth.cache.js';

const luke = {
  id: 'u1',
  email: 'luke@rebellion.org',
  roleId: 'r1',
  roleName: 'REGULAR',
};
const configWithTtl = (seconds: number) =>
  ({ get: () => seconds }) as unknown as AppConfigService;

describe('UserAuthCache', () => {
  const users = { findById: vi.fn() };

  beforeEach(() => {
    users.findById.mockReset();
    users.findById.mockResolvedValue(luke);
  });

  it('consulta la base una vez y luego sirve desde la caché', async () => {
    const cache = new UserAuthCache(
      createCache(),
      users as unknown as UsersRepository,
      configWithTtl(60),
    );
    expect(await cache.get('u1')).toEqual(luke);
    expect(await cache.get('u1')).toEqual(luke);
    expect(users.findById).toHaveBeenCalledTimes(1);
  });

  it('comparte la consulta entre requests concurrentes', async () => {
    const cache = new UserAuthCache(
      createCache(),
      users as unknown as UsersRepository,
      configWithTtl(60),
    );
    await Promise.all([cache.get('u1'), cache.get('u1'), cache.get('u1')]);
    expect(users.findById).toHaveBeenCalledTimes(1);
  });

  it('no cachea un usuario inexistente', async () => {
    users.findById.mockResolvedValueOnce(null).mockResolvedValueOnce(luke);
    const cache = new UserAuthCache(
      createCache(),
      users as unknown as UsersRepository,
      configWithTtl(60),
    );
    expect(await cache.get('u1')).toBeNull();
    expect(await cache.get('u1')).toEqual(luke);
  });

  it('con AUTH_CACHE_TTL=0 consulta la base en cada request', async () => {
    const cache = new UserAuthCache(
      createCache(),
      users as unknown as UsersRepository,
      configWithTtl(0),
    );
    await cache.get('u1');
    await cache.get('u1');
    expect(users.findById).toHaveBeenCalledTimes(2);
  });

  it('propaga los errores de la base (el guard responde 503)', async () => {
    users.findById.mockRejectedValue(new Error('db caída'));
    const cache = new UserAuthCache(
      createCache(),
      users as unknown as UsersRepository,
      configWithTtl(60),
    );
    await expect(cache.get('u1')).rejects.toThrow('db caída');
  });

  it('con el store acotado, descarta al usuario menos usado al superar el máximo', async () => {
    users.findById.mockImplementation((id: string) =>
      Promise.resolve({ ...luke, id }),
    );
    const cache = new UserAuthCache(
      createCache({ stores: [createUserAuthStore(2)] }),
      users as unknown as UsersRepository,
      configWithTtl(60),
    );
    await cache.get('u1');
    await cache.get('u2');
    await cache.get('u1'); // u1 pasa a ser el más reciente
    await cache.get('u3'); // supera el máximo: sale u2
    users.findById.mockClear();

    await cache.get('u1');
    await cache.get('u3');
    expect(users.findById).not.toHaveBeenCalled();
    await cache.get('u2');
    expect(users.findById).toHaveBeenCalledExactlyOnceWith('u2');
  });
});
