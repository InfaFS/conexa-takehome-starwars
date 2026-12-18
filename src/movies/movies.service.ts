import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateMovieDto } from './dto/create-movie.dto.js';
import type { UpdateMovieDto } from './dto/update-movie.dto.js';
import type { Movie } from './movie.model.js';
import { MoviesCache } from './movies.cache.js';
import { type MovieChanges, MoviesRepository } from './movies.repository.js';

export interface UpdateMovieResult {
  movie: Movie;
  warnings: string[];
}

@Injectable()
export class MoviesService {
  constructor(
    private readonly repository: MoviesRepository,
    private readonly cache: MoviesCache,
  ) {}

  /** Lista desde la caché, ordenada por fecha de estreno y título. */
  async list(): Promise<Movie[]> {
    const movies = await this.cache.list();
    return movies.sort(
      (a, b) =>
        a.releaseDate.localeCompare(b.releaseDate) ||
        a.title.localeCompare(b.title),
    );
  }

  async findOne(id: string): Promise<Movie> {
    const movie = await this.cache.get(id);
    if (!movie) {
      throw new NotFoundException('Película no encontrada');
    }
    return movie;
  }

  async create(dto: CreateMovieDto): Promise<Movie> {
    const movie = await this.repository.create({
      title: dto.title,
      episodeId: dto.episodeId ?? null,
      director: dto.director,
      producer: dto.producer,
      releaseDate: dto.releaseDate,
      openingCrawl: dto.openingCrawl ?? null,
    });
    this.cache.set(movie);
    return movie;
  }

  /**
   * Actualización parcial. El bloqueo para la sincronización es explícito
   * (ADR 0003): solo cambia si el admin envía `syncLocked`. Si edita una
   * película de SWAPI sin bloquearla, la próxima sincronización la sobrescribe.
   */
  async update(id: string, dto: UpdateMovieDto): Promise<UpdateMovieResult> {
    const changes: MovieChanges = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('Enviá al menos un campo para actualizar');
    }

    // Base y caché en exclusión mutua por película: ver MoviesCache.exclusive().
    const updated = await this.cache.exclusive(id, async () => {
      const movie = await this.repository.update(id, changes);
      if (movie) this.cache.set(movie);
      // No existe o está borrada: por las dudas, que tampoco quede en la caché.
      else this.cache.delete(id);
      return movie;
    });
    if (!updated) {
      throw new NotFoundException('Película no encontrada');
    }
    return { movie: updated, warnings: buildUpdateWarnings(updated, changes) };
  }

  async remove(id: string): Promise<void> {
    const deleted = await this.cache.exclusive(id, async () => {
      const result = await this.repository.softDelete(id);
      this.cache.delete(id);
      return result;
    });
    if (!deleted) {
      throw new NotFoundException('Película no encontrada');
    }
  }
}

export const UNLOCKED_EDIT_WARNING =
  'La película proviene de SWAPI y no está bloqueada (syncLocked = false): ' +
  'la próxima sincronización sobrescribirá estos cambios. ' +
  'Enviá syncLocked: true para conservarlos.';

/**
 * Avisa cuando se editan datos de una película de SWAPI que queda sin
 * bloquear: el admin puede querer eso (un cambio temporal), pero lo más
 * probable es que se haya olvidado del bloqueo (ADR 0003).
 */
function buildUpdateWarnings(movie: Movie, changes: MovieChanges): string[] {
  const editedContent = Object.keys(changes).some(
    (key) => key !== 'syncLocked',
  );
  return movie.externalId !== null && !movie.syncLocked && editedContent
    ? [UNLOCKED_EDIT_WARNING]
    : [];
}
