import { KeyedLock } from './keyed-lock.js';

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => (resolve = res));
  return { promise, resolve };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

describe('KeyedLock', () => {
  it('ejecuta de a una las tareas de la misma clave, en orden de llegada', async () => {
    const lock = new KeyedLock();
    const first = deferred();
    const events: string[] = [];

    const a = lock.run('m1', async () => {
      events.push('a:start');
      await first.promise;
      events.push('a:end');
    });
    const b = lock.run('m1', async () => {
      events.push('b:start');
    });

    await tick();
    expect(events).toEqual(['a:start']);
    first.resolve();
    await Promise.all([a, b]);
    expect(events).toEqual(['a:start', 'a:end', 'b:start']);
  });

  it('no bloquea tareas de claves distintas', async () => {
    const lock = new KeyedLock();
    const blocker = deferred();
    const a = lock.run('m1', () => blocker.promise);
    let otherRan = false;
    await lock.run('m2', async () => {
      otherRan = true;
    });
    expect(otherRan).toBe(true);
    blocker.resolve();
    await a;
  });

  it('libera la clave aunque la tarea falle, y propaga el error', async () => {
    const lock = new KeyedLock();
    await expect(
      lock.run('m1', () => Promise.reject(new Error('boom'))),
    ).rejects.toThrow('boom');
    await expect(lock.run('m1', () => Promise.resolve('ok'))).resolves.toBe(
      'ok',
    );
  });

  it('no acumula claves: al terminar todo, el mapa queda vacío', async () => {
    const lock = new KeyedLock();
    await Promise.all([
      lock.run('m1', () => Promise.resolve()),
      lock.run('m1', () => Promise.resolve()),
      lock.run('m2', () => Promise.resolve()),
    ]);
    expect(lock.size).toBe(0);
  });
});
