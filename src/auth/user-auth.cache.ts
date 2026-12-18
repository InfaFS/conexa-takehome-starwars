import { createKeyv } from '@cacheable/memory';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import type { Cache } from 'cache-manager';
import type { AuthenticatedUser } from '../users/authenticated-user.js';
import { AppConfigService } from '../config/app-config.service.js';
import { UsersRepository } from '../users/users.repository.js';

/** Cada cuánto se barren las entradas vencidas que nadie volvió a pedir. */
const EXPIRED_SWEEP_MS = 60_000;

/**
 * Store en memoria acotado para `CacheModule` (ADR 0002): LRU con un máximo de
 * usuarios y barrido periódico de vencidas, así la caché no crece con cada
 * usuario distinto que pasó por la API. Para varias instancias, se reemplaza
 * por un store de Redis sin tocar `UserAuthCache`.
 */
export function createUserAuthStore(maxUsers: number) {
  return createKeyv({ lruSize: maxUsers, checkInterval: EXPIRED_SWEEP_MS });
}

/**
 * Usuario → rol, cacheado por clave con TTL (ADR 0002). Así, si en la base
 * le cambian el rol a alguien o lo eliminan, el cambio aplica dentro del TTL
 * sin depender del vencimiento del token. `AUTH_CACHE_TTL=0` la desactiva.
 */
@Injectable()
export class UserAuthCache {
  private readonly ttlMs: number;
  private readonly inFlight = new Map<
    string,
    Promise<AuthenticatedUser | null>
  >();

  constructor(
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    private readonly users: UsersRepository,
    config: AppConfigService,
  ) {
    this.ttlMs = config.get('AUTH_CACHE_TTL') * 1000;
  }

  async get(userId: string): Promise<AuthenticatedUser | null> {
    if (this.ttlMs === 0) {
      return this.users.findById(userId);
    }
    const key = `auth:user:${userId}`;
    const cached = await this.cache.get<AuthenticatedUser>(key);
    if (cached) {
      return cached;
    }

    let pending = this.inFlight.get(key);
    if (!pending) {
      pending = this.users
        .findById(userId)
        .then(async (user) => {
          // Un usuario inexistente no se cachea: si se crea después, se encuentra.
          if (user) await this.cache.set(key, user, this.ttlMs);
          return user;
        })
        .finally(() => this.inFlight.delete(key));
      this.inFlight.set(key, pending);
    }
    return pending;
  }
}
