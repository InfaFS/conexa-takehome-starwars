import type { MoviesCache } from '../movies/movies.cache.js';
import type { ExternalMovie, MoviesSource } from './movies-source.js';
import type { MoviesSyncRepository } from './movies-sync.repository.js';
import {
  MoviesSyncService,
  SyncInProgressError,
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
    repository.apply.mockResolvedValue(undefined);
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
    expect(service.isRunning).toBe(false);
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
    expect(service.isRunning).toBe(false);
  });

  it('si falla la recarga de la caché, la sincronización igual se considera aplicada', async () => {
    cache.refresh.mockRejectedValue(new Error('db caída'));
    await expect(service.sync('manual')).resolves.toMatchObject({ created: 1 });
  });
});
