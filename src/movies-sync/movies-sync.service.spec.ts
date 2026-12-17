import type { MoviesCache } from '../movies/movies.cache.js';
import type { ExternalMovie, MoviesSource } from './movies-source.js';
import type { MoviesSyncRepository } from './movies-sync.repository.js';
import {
  MoviesSyncService,
  SyncInProgressError,
  summarize,
} from './movies-sync.service.js';

const film: ExternalMovie = {
  externalId: '1',
  title: 'A New Hope',
  episodeId: 4,
  director: 'George Lucas',
  producer: 'Gary Kurtz',
  releaseDate: '1977-05-25',
  openingCrawl: null,
};

describe('MoviesSyncService', () => {
  const source = { fetchAll: vi.fn() };
  const repository = { findAllSynced: vi.fn(), apply: vi.fn() };
  const cache = { refresh: vi.fn() };
  let service: MoviesSyncService;

  beforeEach(() => {
    vi.resetAllMocks();
    source.fetchAll.mockResolvedValue([film]);
    repository.findAllSynced.mockResolvedValue([]);
    repository.apply.mockResolvedValue({
      created: 1,
      updated: 0,
      skippedLocked: 0,
      skippedDeleted: 0,
    });
    cache.refresh.mockResolvedValue(undefined);
    service = new MoviesSyncService(
      source as unknown as MoviesSource,
      repository as unknown as MoviesSyncRepository,
      cache as unknown as MoviesCache,
    );
  });

  it('calcula el plan, lo aplica y recarga la caché', async () => {
    const summary = await service.sync('manual');
    expect(summary.created).toBe(1);
    expect(repository.apply).toHaveBeenCalledWith(
      expect.objectContaining({ toCreate: [film], toUpdate: [] }),
    );
    expect(cache.refresh).toHaveBeenCalled();
  });

  it('no aplica nada si la fuente falla', async () => {
    source.fetchAll.mockRejectedValue(new Error('SWAPI caído'));
    await expect(service.sync('manual')).rejects.toThrow('SWAPI caído');
    expect(repository.apply).not.toHaveBeenCalled();
    // El lock se libera: la siguiente sincronización puede correr.
    source.fetchAll.mockResolvedValue([film]);
    await expect(service.sync('manual')).resolves.toMatchObject({ created: 1 });
  });

  it('rechaza una segunda sincronización mientras hay una en curso', async () => {
    let release!: (value: ExternalMovie[]) => void;
    source.fetchAll.mockReturnValue(
      new Promise((resolve) => (release = resolve)),
    );
    const first = service.sync('cron');
    await expect(service.sync('manual')).rejects.toThrow(SyncInProgressError);
    release([film]);
    await first;
    await expect(service.sync('manual')).resolves.toBeDefined();
  });

  it('si falla la recarga de la caché, la sincronización igual se considera aplicada', async () => {
    cache.refresh.mockRejectedValue(new Error('db caída'));
    await expect(service.sync('manual')).resolves.toMatchObject({ created: 1 });
  });
});

describe('summarize', () => {
  const planned = {
    created: 1,
    updated: 3,
    unchanged: 2,
    skippedLocked: 1,
    skippedDeleted: 0,
    missingInSource: 0,
  };

  it('reporta lo aplicado y no lo planificado', () => {
    expect(
      summarize(planned, {
        created: 1,
        updated: 1,
        skippedLocked: 1,
        skippedDeleted: 1,
      }),
    ).toEqual({
      created: 1,
      updated: 1,
      unchanged: 2,
      skippedLocked: 2,
      skippedDeleted: 1,
      missingInSource: 0,
    });
  });
});
