import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service.js';

const KEY_LENGTH = 64;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;

function scryptAsync(
  password: string,
  salt: Buffer,
  cost: number,
): Promise<Buffer> {
  const N = 2 ** cost;
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      KEY_LENGTH,
      { N, r: BLOCK_SIZE, p: PARALLELIZATION, maxmem: 256 * N * BLOCK_SIZE },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

/**
 * Hash de contraseñas con scrypt (`node:crypto`), sin dependencias nativas.
 *
 * Formato: `scrypt$<cost>$<salt base64>$<hash base64>`. El costo viaja en el
 * hash, así que un cambio de `PASSWORD_HASH_COST` no invalida los existentes.
 */
@Injectable()
export class PasswordHasher {
  private readonly cost: number;
  private dummyHash: Promise<string> | null = null;

  constructor(config: AppConfigService) {
    this.cost = config.get('PASSWORD_HASH_COST');
  }

  async hash(password: string): Promise<string> {
    const salt = randomBytes(16);
    const key = await scryptAsync(password, salt, this.cost);
    return [
      'scrypt',
      this.cost,
      salt.toString('base64'),
      key.toString('base64'),
    ].join('$');
  }

  /**
   * Verifica una contraseña. Si no hay hash (el usuario no existe), compara
   * contra un hash ficticio para que la respuesta tarde lo mismo y no revele
   * qué emails están registrados.
   */
  async verify(
    password: string,
    storedHash: string | undefined,
  ): Promise<boolean> {
    const hash = storedHash ?? (await this.getDummyHash());
    const [algorithm, cost, salt, expected] = hash.split('$');
    if (algorithm !== 'scrypt' || !cost || !salt || !expected) {
      return false;
    }
    const expectedKey = Buffer.from(expected, 'base64');
    const actualKey = await scryptAsync(
      password,
      Buffer.from(salt, 'base64'),
      Number(cost),
    );
    const matches =
      expectedKey.length === actualKey.length &&
      timingSafeEqual(expectedKey, actualKey);
    return matches && storedHash !== undefined;
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hash(randomBytes(16).toString('hex'));
    return this.dummyHash;
  }
}
