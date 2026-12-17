import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateMovieDto, UpdateMovieDto } from './dto/movie.dto.js';
import type { Movie } from './movie.model.js';
import { MoviesCache } from './movies.cache.js';
import { type MovieChanges, MoviesRepository } from './movies.repository.js';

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
   * Editar una película que viene de SWAPI la bloquea para la sincronización
   * (ADR 0003), salvo que el admin envíe `syncLocked` explícitamente.
   */
  async update(id: string, dto: UpdateMovieDto): Promise<Movie> {
    const changes: MovieChanges = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('Enviá al menos un campo para actualizar');
    }

    const existing = await this.findOne(id);
    if (changes.syncLocked === undefined && existing.externalId !== null) {
      changes.syncLocked = true;
    }

    const updated = await this.repository.update(id, changes);
    if (!updated) {
      // Se borró entre la lectura y la escritura.
      this.cache.delete(id);
      throw new NotFoundException('Película no encontrada');
    }
    this.cache.set(updated);
    return updated;
  }

  async remove(id: string): Promise<void> {
    const deleted = await this.repository.softDelete(id);
    this.cache.delete(id);
    if (!deleted) {
      throw new NotFoundException('Película no encontrada');
    }
  }
}
