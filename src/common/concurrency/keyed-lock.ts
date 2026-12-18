/**
 * Exclusión mutua por clave, dentro del proceso: las tareas con la misma clave
 * corren de a una, en orden de llegada; las de claves distintas, en paralelo.
 *
 * Sirve para que "escribir en la base y reflejarlo en la caché" sea atómico
 * respecto de otras operaciones sobre el mismo recurso (ADR 0002). Con varias
 * instancias no alcanza: cada una tiene su propio lock (y su propia caché).
 */
export class KeyedLock<K = string> {
  /** Promesa que se resuelve cuando termina la última tarea encolada por clave. */
  private readonly tails = new Map<K, Promise<void>>();

  async run<T>(key: K, task: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    let release!: () => void;
    const done = new Promise<void>((resolve) => (release = resolve));
    const tail = previous.then(() => done);
    this.tails.set(key, tail);

    await previous;
    try {
      return await task();
    } finally {
      release();
      // Si nadie se encoló detrás, se libera la entrada: el mapa no crece.
      if (this.tails.get(key) === tail) this.tails.delete(key);
    }
  }

  /** Claves con tareas en curso o encoladas (para tests). */
  get size(): number {
    return this.tails.size;
  }
}
