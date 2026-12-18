import { validateEnv } from './env.schema.js';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(32),
};

describe('validateEnv', () => {
  it('aplica los valores por defecto y convierte tipos', () => {
    const env = validateEnv({ ...base, PORT: '8080', SYNC_ON_STARTUP: 'true' });
    expect(env).toMatchObject({
      PORT: 8080,
      SYNC_ON_STARTUP: true,
      SYNC_CRON_ENABLED: true,
      AUTH_CACHE_TTL: 60,
      AUTH_CACHE_MAX_USERS: 10_000,
      JWT_EXPIRES_IN: '1h',
    });
  });

  it('falla al arrancar si falta una variable obligatoria', () => {
    expect(() => validateEnv({ JWT_SECRET: 'x'.repeat(32) })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('exige un JWT_SECRET de al menos 32 caracteres', () => {
    expect(() => validateEnv({ ...base, JWT_SECRET: 'corto' })).toThrow(
      /32 caracteres/,
    );
  });

  it('valida el formato de JWT_EXPIRES_IN', () => {
    expect(() => validateEnv({ ...base, JWT_EXPIRES_IN: 'una hora' })).toThrow(
      /JWT_EXPIRES_IN/,
    );
  });

  it('rechaza booleanos ambiguos', () => {
    expect(() => validateEnv({ ...base, SYNC_ON_STARTUP: 'yes' })).toThrow(
      /SYNC_ON_STARTUP/,
    );
  });
});
