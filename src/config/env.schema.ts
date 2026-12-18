import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

/**
 * Variables de entorno de la aplicación. Se validan al arrancar: si falta una
 * obligatoria o tiene un valor inválido, la app no levanta.
 */
export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGINS: z.string().default('*'),

  DATABASE_URL: z.url(),
  /** Solo para tests: borra el esquema al conectar y vuelve a aplicar las migraciones. */
  DATABASE_DROP_SCHEMA: booleanString.default(false),

  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET debe tener al menos 32 caracteres (HS256)'),
  JWT_EXPIRES_IN: z
    .string()
    .regex(
      /^\d+[smhd]$/,
      'JWT_EXPIRES_IN debe tener el formato <número><s|m|h|d>, por ejemplo 1h',
    )
    .default('1h'),
  /** Parámetro de costo de scrypt (N = 2^cost). Los tests usan uno más bajo. */
  PASSWORD_HASH_COST: z.coerce.number().int().min(10).max(20).default(15),

  ADMIN_EMAIL: z.email().optional(),
  ADMIN_PASSWORD: z.string().min(8).optional(),

  /** TTL en segundos de la caché de autorización. 0 la desactiva (ADR 0002). */
  AUTH_CACHE_TTL: z.coerce.number().int().min(0).default(60),
  /** Máximo de usuarios en la caché de autorización; descarta el menos usado (ADR 0002). */
  AUTH_CACHE_MAX_USERS: z.coerce.number().int().positive().default(10_000),
  /** TTL en segundos de la caché de películas (ADR 0002). */
  MOVIES_CACHE_TTL: z.coerce.number().int().min(1).default(300),

  SWAPI_BASE_URL: z.url().default('https://www.swapi.tech/api'),
  SWAPI_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  SWAPI_RETRIES: z.coerce.number().int().min(0).max(5).default(2),

  SYNC_CRON_ENABLED: booleanString.default(true),
  SYNC_CRON: z.string().default('0 3 * * *'),
  SYNC_ON_STARTUP: booleanString.default(false),

  THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
  THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),
  THROTTLE_AUTH_LIMIT: z.coerce.number().int().positive().default(10),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Configuración inválida:\n${details}`);
  }
  return result.data;
}
