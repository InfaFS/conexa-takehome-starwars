import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Not, type Repository } from 'typeorm';
import { MovieEntity } from '../movies/movie.entity.js';
import type { ExistingSyncedMovie, SyncPlan } from './sync-plan.js';

@Injectable()
export class MoviesSyncRepository {
  constructor(
    @InjectRepository(MovieEntity)
    private readonly movies: Repository<MovieEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  /**
   * Todas las películas que vienen de la fuente externa, incluidas las
   * borradas (para no revivirlas y para detectar las que ya no están en la
   * fuente). El catálogo es chico (ADR 0002).
   */
  async findAllSynced(): Promise<ExistingSyncedMovie[]> {
    const rows = await this.movies.find({
      where: { externalId: Not(IsNull()) },
      withDeleted: true,
    });
    return rows.map((row) => ({
      id: row.id,
      externalId: row.externalId!,
      syncLocked: row.syncLocked,
      deleted: row.deletedAt !== null,
      title: row.title,
      episodeId: row.episodeId,
      director: row.director,
      producer: row.producer,
      releaseDate: row.releaseDate,
      openingCrawl: row.openingCrawl,
    }));
  }

  /**
   * Aplica el plan en una sola transacción: se aplica completo o no se aplica.
   * Los UPDATE vuelven a exigir "no bloqueada y no borrada", por si un admin
   * la editó o la borró entre el cálculo del plan y este momento.
   */
  async apply(plan: SyncPlan): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(MovieEntity);
      if (plan.toCreate.length) {
        await repository.insert(
          plan.toCreate.map((movie) => ({ ...movie, syncLocked: false })),
        );
      }
      for (const { id, fields } of plan.toUpdate) {
        await repository.update(
          { id, syncLocked: false, deletedAt: IsNull() },
          fields,
        );
      }
    });
  }
}
