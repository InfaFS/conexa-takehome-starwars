import type { AppConfigService } from '../../config/app-config.service.js';
import { PasswordHasher } from './password-hasher.js';

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher({
    get: () => 10,
  } as unknown as AppConfigService);

  it('verifica la contraseña correcta', async () => {
    const hash = await hasher.hash('MayTheForce1');
    expect(hash).toMatch(/^scrypt\$10\$/);
    expect(await hasher.verify('MayTheForce1', hash)).toBe(true);
  });

  it('rechaza una contraseña incorrecta', async () => {
    const hash = await hasher.hash('MayTheForce1');
    expect(await hasher.verify('otra', hash)).toBe(false);
  });

  it('usa un salt distinto en cada hash', async () => {
    expect(await hasher.hash('igual')).not.toBe(await hasher.hash('igual'));
  });

  it('sin hash (usuario inexistente) responde false después de hacer el mismo trabajo', async () => {
    expect(await hasher.verify('lo-que-sea', undefined)).toBe(false);
  });

  it('rechaza hashes con formato inválido', async () => {
    expect(await hasher.verify('x', 'bcrypt$algo')).toBe(false);
  });
});
