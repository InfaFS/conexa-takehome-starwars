import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, type Repository } from 'typeorm';
import { MovieEntity } from './movie.entity.js';
import type { Movie, MovieFields } from './movie.model.js';

export type MovieChanges = Partial<MovieFields> & { syncLocked?: boolean };

@Injectable()
export class MoviesRepository {
  constructor(
    @InjectRepository(MovieEntity)
    private readonly movies: Repository<MovieEntity>,
  ) {}

  /** Todas las películas no borradas (el soft delete las excluye por defecto). */
  async findAllActive(): Promise<Map<string, Movie>> {
    const rows = await this.movies.find();
    return new Map(rows.map((row) => [row.id, toMovie(row)]));
  }

  async findActiveById(id: string): Promise<Movie | null> {
    const row = await this.movies.findOne({ where: { id } });
    return row ? toMovie(row) : null;
  }

  async create(fields: MovieFields): Promise<Movie> {
    const saved = await this.movies.save(
      this.movies.create({ ...fields, externalId: null, syncLocked: false }),
    );
    return toMovie(saved);
  }

  /**
   * Un único UPDATE ... WHERE id AND deleted_at IS NULL: si la película se
   * borró entre la lectura y la escritura no se "revive" (a diferencia de
   * `save()`, que la volvería a insertar). Devuelve `null` si no existe.
   */
  async update(id: string, changes: MovieChanges): Promise<Movie | null> {
    const result = await this.movies.update(
      { id, deletedAt: IsNull() },
      changes,
    );
    if (!result.affected) {
      return null;
    }
    return this.findActiveById(id);
  }

  /** Soft delete. Devuelve `false` si no existe o ya estaba borrada. */
  async softDelete(id: string): Promise<boolean> {
    const result = await this.movies.softDelete({ id, deletedAt: IsNull() });
    return Boolean(result.affected);
  }
}

export function toMovie(row: MovieEntity): Movie {
  return {
    id: row.id,
    externalId: row.externalId,
    syncLocked: row.syncLocked,
    title: row.title,
    episodeId: row.episodeId,
    director: row.director,
    producer: row.producer,
    releaseDate: row.releaseDate,
    openingCrawl: row.openingCrawl,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
