import { SnapshotCache, type SnapshotCacheOptions } from './snapshot-cache.js';

type Item = { name: string };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('SnapshotCache', () => {
  let now: number;
  let loader: ReturnType<typeof vi.fn<() => Promise<Map<string, Item>>>>;

  const build = (overrides: Partial<SnapshotCacheOptions<string, Item>> = {}) =>
    new SnapshotCache<string, Item>({
      name: 'test',
      ttlMs: 1000,
      loader,
      staleWhileRevalidate: false,
      now: () => now,
      ...overrides,
    });

  beforeEach(() => {
    now = 0;
    loader = vi.fn(async () => new Map([['a', { name: 'A' }]]));
  });

  it('carga una vez y sirve desde memoria mientras no venza el TTL', async () => {
    const cache = build();
    expect(await cache.get('a')).toEqual({ name: 'A' });
    now = 999;
    expect(await cache.values()).toEqual([{ name: 'A' }]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('comparte una sola recarga entre llamadas concurrentes', async () => {
    const cache = build();
    await Promise.all([cache.get('a'), cache.get('a'), cache.values()]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('devuelve copias: modificar el resultado no altera la caché', async () => {
    const cache = build();
    const item = await cache.get('a');
    item!.name = 'modificado';
    expect(await cache.get('a')).toEqual({ name: 'A' });
  });

  it('con ttl 0 recarga en cada lectura', async () => {
    const cache = build({ ttlMs: 0 });
    await cache.get('a');
    await cache.get('a');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  describe('sin stale-while-revalidate (fail closed)', () => {
    it('al vencer el TTL espera la recarga', async () => {
      const cache = build();
      await cache.get('a');
      loader.mockResolvedValueOnce(new Map([['a', { name: 'A2' }]]));
      now = 1000;
      expect(await cache.get('a')).toEqual({ name: 'A2' });
    });

    it('si la recarga falla propaga el error en lugar de servir datos vencidos', async () => {
      const cache = build();
      await cache.get('a');
      loader.mockRejectedValueOnce(new Error('db caída'));
      now = 1000;
      await expect(cache.get('a')).rejects.toThrow('db caída');
    });
  });

  describe('con stale-while-revalidate', () => {
    it('al vencer el TTL responde con el snapshot actual y recarga en segundo plano', async () => {
      const cache = build({ staleWhileRevalidate: true });
      await cache.get('a');
      const pending = deferred<Map<string, Item>>();
      loader.mockReturnValueOnce(pending.promise);
      now = 1000;

      expect(await cache.get('a')).toEqual({ name: 'A' });
      pending.resolve(new Map([['a', { name: 'A2' }]]));
      await pending.promise;
      await Promise.resolve();
      expect(await cache.get('a')).toEqual({ name: 'A2' });
    });

    it('si la recarga falla sigue sirviendo el snapshot anterior', async () => {
      const cache = build({ staleWhileRevalidate: true });
      await cache.get('a');
      loader.mockRejectedValueOnce(new Error('db caída'));
      now = 1000;
      expect(await cache.get('a')).toEqual({ name: 'A' });
    });

    it('sin snapshot previo, un error de carga se propaga', async () => {
      loader.mockRejectedValueOnce(new Error('db caída'));
      const cache = build({ staleWhileRevalidate: true });
      await expect(cache.get('a')).rejects.toThrow('db caída');
    });
  });

  describe('escrituras (write-through) y contador de versión', () => {
    it('set y delete actualizan el snapshot sin recargar', async () => {
      const cache = build();
      await cache.get('a');
      cache.set('b', { name: 'B' });
      cache.delete('a');
      expect(await cache.values()).toEqual([{ name: 'B' }]);
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('descarta una recarga que leyó antes de una escritura concurrente y vuelve a cargar', async () => {
      const cache = build();
      await cache.get('a');

      const stale = deferred<Map<string, Item>>();
      loader
        .mockReturnValueOnce(stale.promise)
        .mockResolvedValueOnce(new Map([['a', { name: 'editado' }]]));
      now = 1000;

      const reading = cache.get('a'); // arranca la recarga (lee el dato viejo)
      cache.set('a', { name: 'editado' }); // escritura mientras la recarga está en vuelo
      stale.resolve(new Map([['a', { name: 'A' }]]));

      expect(await reading).toEqual({ name: 'editado' });
      expect(loader).toHaveBeenCalledTimes(3);
    });

    it('falla si no logra un snapshot consistente tras varios intentos', async () => {
      const cache = build({ maxReloadAttempts: 2 });
      loader.mockImplementation(async () => {
        cache.set('x', { name: 'x' }); // siempre hay una escritura en medio
        return new Map();
      });
      await expect(cache.get('a')).rejects.toThrow(/snapshot consistente/);
    });

    it('refresh fuerza una recarga completa', async () => {
      const cache = build();
      await cache.get('a');
      loader.mockResolvedValueOnce(new Map([['z', { name: 'Z' }]]));
      await cache.refresh();
      expect(await cache.values()).toEqual([{ name: 'Z' }]);
    });
  });
});
