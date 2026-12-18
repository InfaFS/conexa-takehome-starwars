import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Movie } from './movie.model.js';
import { MoviesCache } from './movies.cache.js';
import { MoviesRepository } from './movies.repository.js';
import { MoviesService, UNLOCKED_EDIT_WARNING } from './movies.service.js';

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

describe('MoviesService', () => {
  const repository = { create: vi.fn(), update: vi.fn(), softDelete: vi.fn() };
  const cache = {
    list: vi.fn(),
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
    exclusive: vi.fn(),
  };
  let service: MoviesService;

  beforeEach(async () => {
    vi.resetAllMocks();
    cache.exclusive.mockImplementation(
      (_id: string, task: () => Promise<unknown>) => task(),
    );
    const moduleRef = await Test.createTestingModule({
      providers: [
        MoviesService,
        { provide: MoviesRepository, useValue: repository },
        { provide: MoviesCache, useValue: cache },
      ],
    }).compile();
    service = moduleRef.get(MoviesService);
  });

  it('lista ordenado por fecha de estreno y título', async () => {
    cache.list.mockResolvedValue([
      movie({ id: '3', title: 'B', releaseDate: '1980-05-21' }),
      movie({ id: '2', title: 'Z', releaseDate: '1977-05-25' }),
      movie({ id: '1', title: 'A', releaseDate: '1977-05-25' }),
    ]);
    expect((await service.list()).map((m) => m.id)).toEqual(['1', '2', '3']);
  });

  it('findOne responde 404 si no existe', async () => {
    cache.get.mockResolvedValue(null);
    await expect(service.findOne('x')).rejects.toThrow(NotFoundException);
  });

  it('create persiste y actualiza la caché (write-through)', async () => {
    const created = movie();
    repository.create.mockResolvedValue(created);
    await service.create({
      title: 'A New Hope',
      director: 'George Lucas',
      producer: 'Gary Kurtz',
      releaseDate: '1977-05-25',
    });
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ episodeId: null, openingCrawl: null }),
    );
    expect(cache.set).toHaveBeenCalledWith(created);
  });

  describe('update', () => {
    it('editar sin syncLocked no bloquea: la próxima sincronización la sobrescribe', async () => {
      repository.update.mockResolvedValue(movie({ externalId: '1' }));
      await service.update('m1', { title: 'Editada' });
      expect(repository.update).toHaveBeenCalledWith('m1', {
        title: 'Editada',
      });
    });

    it('syncLocked: true en el body bloquea la película', async () => {
      repository.update.mockResolvedValue(
        movie({ externalId: '1', syncLocked: true }),
      );
      await service.update('m1', { title: 'Editada', syncLocked: true });
      expect(repository.update).toHaveBeenCalledWith('m1', {
        title: 'Editada',
        syncLocked: true,
      });
    });

    it('syncLocked: false en el body la desbloquea', async () => {
      repository.update.mockResolvedValue(movie({ externalId: '1' }));
      await service.update('m1', { syncLocked: false });
      expect(repository.update).toHaveBeenCalledWith('m1', {
        syncLocked: false,
      });
    });

    describe('avisos', () => {
      it('avisa si se editan datos de una película de SWAPI que queda sin bloquear', async () => {
        repository.update.mockResolvedValue(movie({ externalId: '1' }));
        const { warnings } = await service.update('m1', { title: 'Editada' });
        expect(warnings).toEqual([UNLOCKED_EDIT_WARNING]);
      });

      it('no avisa si la edición la deja bloqueada', async () => {
        repository.update.mockResolvedValue(
          movie({ externalId: '1', syncLocked: true }),
        );
        const { warnings } = await service.update('m1', {
          title: 'Editada',
          syncLocked: true,
        });
        expect(warnings).toEqual([]);
      });

      it('no avisa al solo desbloquear (es intencional que vuelva a sincronizarse)', async () => {
        repository.update.mockResolvedValue(movie({ externalId: '1' }));
        const { warnings } = await service.update('m1', { syncLocked: false });
        expect(warnings).toEqual([]);
      });

      it('no avisa en películas creadas a mano (el sync no las toca)', async () => {
        repository.update.mockResolvedValue(movie());
        const { warnings } = await service.update('m1', { title: 'Editada' });
        expect(warnings).toEqual([]);
      });
    });

    it('rechaza un body sin campos', async () => {
      await expect(service.update('m1', {})).rejects.toThrow(
        BadRequestException,
      );
    });

    it('responde 404 si no existe o está borrada, y la quita de la caché', async () => {
      repository.update.mockResolvedValue(null);
      await expect(service.update('m1', { title: 'x' })).rejects.toThrow(
        NotFoundException,
      );
      expect(cache.delete).toHaveBeenCalledWith('m1');
    });

    it('actualiza la caché con lo que devolvió la base', async () => {
      const updated = movie({ title: 'Editada' });
      repository.update.mockResolvedValue(updated);
      expect((await service.update('m1', { title: 'Editada' })).movie).toBe(
        updated,
      );
      expect(cache.set).toHaveBeenCalledWith(updated);
    });
  });

  describe('remove', () => {
    it('hace soft delete y la quita de la caché', async () => {
      repository.softDelete.mockResolvedValue(true);
      await service.remove('m1');
      expect(repository.softDelete).toHaveBeenCalledWith('m1');
      expect(cache.delete).toHaveBeenCalledWith('m1');
    });

    it('escribe la base y la caché en exclusión mutua por película', async () => {
      repository.softDelete.mockResolvedValue(true);
      await service.remove('m1');
      expect(cache.exclusive).toHaveBeenCalledWith('m1', expect.any(Function));
    });

    it('responde 404 si no existe', async () => {
      repository.softDelete.mockResolvedValue(false);
      await expect(service.remove('m1')).rejects.toThrow(NotFoundException);
    });
  });
});
