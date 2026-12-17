import { Logger } from '@nestjs/common';

export interface SnapshotCacheOptions<K, V> {
  /** Nombre para los logs. */
  name: string;
  /** Tiempo de vida del snapshot en milisegundos. `0` = siempre recargar. */
  ttlMs: number;
  /** Carga el snapshot completo desde la fuente (normalmente, la base). */
  loader: () => Promise<Map<K, V>>;
  /**
   * `true`: al vencer el TTL se sirve el snapshot actual y la recarga corre en
   * segundo plano; si la recarga falla se sigue sirviendo el anterior.
   * `false`: al vencer, se espera la recarga; si falla, se propaga el error
   * (fail closed).
   */
  staleWhileRevalidate: boolean;
  /** Copia de un valor al devolverlo. Por defecto, `structuredClone`. */
  clone?: (value: V) => V;
  /** Reloj inyectable para los tests. */
  now?: () => number;
  /** Reintentos de recarga cuando una escritura concurrente invalida la lectura. */
  maxReloadAttempts?: number;
}

/**
 * Caché en memoria de un catálogo chico, guardado completo (ADR 0002).
 *
 * - Una sola recarga a la vez: las llamadas concurrentes comparten la promesa.
 * - Contador de versión: cada escritura (`set`/`delete`) lo incrementa; si una
 *   recarga ve que la versión cambió mientras leía, descarta su resultado y
 *   vuelve a cargar, para no pisar el snapshot con datos más viejos.
 * - Devuelve copias: nadie puede modificar el snapshot desde afuera.
 */
export class SnapshotCache<K, V> {
  private readonly logger: Logger;
  private readonly clone: (value: V) => V;
  private readonly now: () => number;
  private readonly maxReloadAttempts: number;

  private snapshot: Map<K, V> | null = null;
  private loadedAt = 0;
  private version = 0;
  private inFlight: Promise<Map<K, V>> | null = null;

  constructor(private readonly options: SnapshotCacheOptions<K, V>) {
    this.logger = new Logger(`SnapshotCache:${options.name}`);
    this.clone = options.clone ?? ((value) => structuredClone(value));
    this.now = options.now ?? Date.now;
    this.maxReloadAttempts = options.maxReloadAttempts ?? 3;
  }

  async get(key: K): Promise<V | undefined> {
    const value = (await this.current()).get(key);
    return value === undefined ? undefined : this.clone(value);
  }

  async values(): Promise<V[]> {
    return [...(await this.current()).values()].map((value) =>
      this.clone(value),
    );
  }

  /** Write-through: actualiza una entrada después de que la fuente confirmó la escritura. */
  set(key: K, value: V): void {
    this.version++;
    this.snapshot?.set(key, this.clone(value));
  }

  /** Quita una entrada después de que la fuente confirmó el borrado. */
  delete(key: K): void {
    this.version++;
    this.snapshot?.delete(key);
  }

  /** Fuerza una recarga completa y espera a que termine. */
  async refresh(): Promise<void> {
    this.version++;
    await this.reload();
  }

  private isFresh(): boolean {
    return (
      this.snapshot !== null &&
      this.options.ttlMs > 0 &&
      this.now() - this.loadedAt < this.options.ttlMs
    );
  }

  private async current(): Promise<Map<K, V>> {
    if (this.isFresh()) {
      return this.snapshot!;
    }

    const stale = this.snapshot;
    if (stale && this.options.staleWhileRevalidate) {
      this.reload().catch((error: unknown) =>
        this.logger.error(
          'Falló la recarga en segundo plano; se sigue sirviendo el snapshot anterior',
          {
            error: error instanceof Error ? error.message : String(error),
          },
        ),
      );
      return stale;
    }

    try {
      return await this.reload();
    } catch (error) {
      if (stale && this.options.staleWhileRevalidate) {
        return stale;
      }
      throw error;
    }
  }

  private reload(): Promise<Map<K, V>> {
    this.inFlight ??= this.load().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async load(): Promise<Map<K, V>> {
    for (let attempt = 1; attempt <= this.maxReloadAttempts; attempt++) {
      const versionAtStart = this.version;
      const data = await this.options.loader();
      if (this.version === versionAtStart) {
        this.snapshot = data;
        this.loadedAt = this.now();
        return data;
      }
      this.logger.debug(
        `Escritura concurrente durante la recarga (intento ${attempt}); se descarta y se vuelve a cargar`,
      );
    }
    throw new Error(
      `No se pudo obtener un snapshot consistente de ${this.options.name} tras ${this.maxReloadAttempts} intentos`,
    );
  }
}
