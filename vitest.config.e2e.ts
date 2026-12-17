import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    // Comparten una base: cada archivo la recrea al arrancar, así que corren de a uno.
    fileParallelism: false,
    hookTimeout: 30_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ?? 'postgres://starwars:starwars@localhost:5433/starwars_test',
      DATABASE_DROP_SCHEMA: 'true',
      JWT_SECRET: 'e2e-secret-that-is-long-enough-for-hs256-0123456789',
      JWT_EXPIRES_IN: '15m',
      PASSWORD_HASH_COST: '10',
      ADMIN_EMAIL: 'admin@test.io',
      ADMIN_PASSWORD: 'Admin12345!',
      // Sin caché de autorización: los tests cambian permisos en la base y verifican el efecto inmediato.
      AUTH_CACHE_TTL: '0',
      MOVIES_CACHE_TTL: '300',
      SYNC_CRON_ENABLED: 'false',
      SYNC_ON_STARTUP: 'false',
      THROTTLE_LIMIT: '10000',
      THROTTLE_AUTH_LIMIT: '10000',
    },
  },
});
