import type { MovieFields } from '../movies/movie.model.js';
import type { ExternalMovie } from './movies-source.js';

/** Estado actual en la base de una película con `external_id` (incluye borradas). */
export interface ExistingSyncedMovie extends MovieFields {
  id: string;
  externalId: string;
  syncLocked: boolean;
  deleted: boolean;
}

export interface SyncSummary {
  created: number;
  updated: number;
  unchanged: number;
  skippedLocked: number;
  skippedDeleted: number;
  missingInSource: number;
}

export interface SyncPlan {
  toCreate: ExternalMovie[];
  toUpdate: { id: string; fields: MovieFields }[];
  summary: SyncSummary;
}

const SYNCED_FIELDS: (keyof MovieFields)[] = [
  'title',
  'episodeId',
  'director',
  'producer',
  'releaseDate',
  'openingCrawl',
];

/**
 * Decide qué hacer con cada película de la fuente (ADR 0003). Función pura:
 * no toca la base ni la red.
 *
 * | En la base                     | Acción     |
 * |--------------------------------|------------|
 * | no existe                      | crear      |
 * | `sync_locked`                  | ignorar    |
 * | borrada                        | ignorar    |
 * | activa, sin bloqueo, distinta  | actualizar |
 * | activa, sin bloqueo, igual     | nada       |
 *
 * Las películas de la base que ya no están en la fuente no se tocan: solo se
 * cuentan en `missingInSource`.
 */
export function computeSyncPlan(
  external: ExternalMovie[],
  existing: ExistingSyncedMovie[],
): SyncPlan {
  const byExternalId = new Map(
    existing.map((movie) => [movie.externalId, movie]),
  );
  const seen = new Set<string>();
  const plan: SyncPlan = {
    toCreate: [],
    toUpdate: [],
    summary: {
      created: 0,
      updated: 0,
      unchanged: 0,
      skippedLocked: 0,
      skippedDeleted: 0,
      missingInSource: 0,
    },
  };

  for (const incoming of external) {
    if (seen.has(incoming.externalId)) continue; // duplicado en la fuente: gana el primero
    seen.add(incoming.externalId);

    const current = byExternalId.get(incoming.externalId);
    const fields = pickFields(incoming);

    if (!current) {
      plan.toCreate.push(incoming);
      plan.summary.created++;
    } else if (current.syncLocked) {
      plan.summary.skippedLocked++;
    } else if (current.deleted) {
      plan.summary.skippedDeleted++;
    } else if (hasChanges(current, fields)) {
      plan.toUpdate.push({ id: current.id, fields });
      plan.summary.updated++;
    } else {
      plan.summary.unchanged++;
    }
  }

  plan.summary.missingInSource = existing.filter(
    (movie) => !seen.has(movie.externalId),
  ).length;
  return plan;
}

function pickFields(movie: MovieFields): MovieFields {
  return {
    title: movie.title,
    episodeId: movie.episodeId,
    director: movie.director,
    producer: movie.producer,
    releaseDate: movie.releaseDate,
    openingCrawl: movie.openingCrawl,
  };
}

function hasChanges(current: MovieFields, incoming: MovieFields): boolean {
  return SYNCED_FIELDS.some((field) => current[field] !== incoming[field]);
}
