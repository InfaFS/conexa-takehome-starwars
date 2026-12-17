import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Not, type Repository } from 'typeorm';
import { MovieEntity } from '../movies/movie.entity.js';
import type { ExistingSyncedMovie, SyncPlan } from './sync-plan.js';

/** Cambios efectivamente aplicados por una sincronización. */
export interface AppliedChanges {
  created: number;
  updated: number;
  /** Planificadas como actualización, pero bloqueadas mientras tanto. */
  skippedLocked: number;
  /** Planificadas como actualización, pero borradas mientras tanto. */
  skippedDeleted: number;
}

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
   * la bloqueó o la borró entre el cálculo del plan y este momento. Devuelve
   * lo que realmente se aplicó: un UPDATE que no afectó filas se clasifica
   * según el estado actual de la película.
   */
  async apply(plan: SyncPlan): Promise<AppliedChanges> {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(MovieEntity);
      const applied: AppliedChanges = {
        created: 0,
        updated: 0,
        skippedLocked: 0,
        skippedDeleted: 0,
      };

      if (plan.toCreate.length) {
        await repository.insert(
          plan.toCreate.map((movie) => ({ ...movie, syncLocked: false })),
        );
        applied.created = plan.toCreate.length;
      }

      for (const { id, fields } of plan.toUpdate) {
        const result = await repository.update(
          { id, syncLocked: false, deletedAt: IsNull() },
          fields,
        );
        if (result.affected) {
          applied.updated++;
          continue;
        }
        // Cambió entre el plan y la escritura: se reporta por qué no se aplicó.
        const current = await repository.findOne({
          where: { id },
          withDeleted: true,
        });
        if (current?.syncLocked) applied.skippedLocked++;
        else if (current?.deletedAt) applied.skippedDeleted++;
      }
      return applied;
    });
  }
}
