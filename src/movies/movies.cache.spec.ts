import type { AppConfigService } from '../config/app-config.service.js';
import type { Movie } from './movie.model.js';
import { MoviesCache } from './movies.cache.js';
import type { MoviesRepository } from './movies.repository.js';
import { MoviesService } from './movies.service.js';

const movie = (overrides: Partial<Movie> = {}): Movie => ({
  id: 'm1',
  externalId: null,
  syncLocked: false,
  title: 'A New Hope',
  episodeId: 4,
  director: 'George Lucas',
  producer: 'Gary Kurtz',
  releaseDate: '1977-05-25',
  openingCrawl: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...overrides,
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => (resolve = res));
  return { promise, resolve };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

/**
 * Carreras entre operaciones concurrentes sobre la misma película: en cada
 * caso, la base responde en el orden "malo" (la segunda operación antes que
 * la primera). Sin la exclusión mutua por película, la caché terminaría con
 * un dato viejo o con una película borrada.
 */
describe('MoviesCache + MoviesService: operaciones concurrentes', () => {
  const repository = {
    findAllActive: vi.fn(),
    findActiveById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    softDelete: vi.fn(),
  };
  let cache: MoviesCache;
  let service: MoviesService;

  beforeEach(async () => {
    vi.resetAllMocks();
    repository.findAllActive.mockResolvedValue(new Map([['m1', movie()]]));
    cache = new MoviesCache(
      repository as unknown as MoviesRepository,
      { get: () => 300 } as unknown as AppConfigService,
    );
    await cache.refresh();
    service = new MoviesService(
      repository as unknown as MoviesRepository,
      cache,
    );
  });

  const cachedIds = async () => (await cache.list()).map((m) => m.id);

  it('PATCH + DELETE: un PATCH tardío no revive la película borrada', async () => {
    const patch = deferred<Movie | null>();
    repository.update.mockReturnValue(patch.promise);
    repository.softDelete.mockResolvedValue(true);

    const updating = service.update('m1', { title: 'Editada' });
    const removing = service.remove('m1');
    await tick();
    // El DELETE espera a que termine el PATCH sobre la misma película.
    expect(repository.softDelete).not.toHaveBeenCalled();

    patch.resolve(movie({ title: 'Editada' }));
    await Promise.all([updating, removing]);
    expect(await cachedIds()).not.toContain('m1');
  });

  it('PATCH + PATCH: la caché queda con la última escritura', async () => {
    const first = deferred<Movie | null>();
    const second = deferred<Movie | null>();
    repository.update
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const a = service.update('m1', { title: 'A' });
    const b = service.update('m1', { title: 'B' });
    await tick();
    second.resolve(movie({ title: 'B' }));
    first.resolve(movie({ title: 'A' }));
    await Promise.all([a, b]);

    expect((await cache.get('m1'))?.title).toBe('B');
  });

  it('lectura que cae a la base + DELETE: no se cachea la película borrada', async () => {
    const read = deferred<Movie | null>();
    repository.findActiveById.mockReturnValue(read.promise);
    repository.softDelete.mockResolvedValue(true);

    const reading = cache.get('m2'); // no está en el snapshot: va a la base
    await tick();
    const removing = service.remove('m2');
    await tick();
    read.resolve(movie({ id: 'm2' }));
    await Promise.all([reading, removing]);

    expect(await cachedIds()).not.toContain('m2');
  });
});
