import type { ExternalMovie } from './movies-source.js';
import { computeSyncPlan, type ExistingSyncedMovie } from './sync-plan.js';

const external = (
  id: string,
  overrides: Partial<ExternalMovie> = {},
): ExternalMovie => ({
  externalId: id,
  title: `Film ${id}`,
  episodeId: Number(id),
  director: 'George Lucas',
  producer: 'Rick McCallum',
  releaseDate: '1999-05-19',
  openingCrawl: 'Turmoil has engulfed the Galactic Republic.',
  ...overrides,
});

const existing = (
  id: string,
  overrides: Partial<ExistingSyncedMovie> = {},
): ExistingSyncedMovie => {
  const { externalId, ...fields } = external(id);
  return {
    id: `db-${id}`,
    externalId,
    syncLocked: false,
    deleted: false,
    ...fields,
    ...overrides,
  };
};

describe('computeSyncPlan', () => {
  it('crea las películas que no existen en la base', () => {
    const plan = computeSyncPlan([external('1'), external('2')], []);
    expect(plan.toCreate.map((m) => m.externalId)).toEqual(['1', '2']);
    expect(plan.summary.created).toBe(2);
  });

  it('actualiza las activas sin bloqueo que tienen diferencias', () => {
    const plan = computeSyncPlan(
      [external('1', { title: 'A New Hope' })],
      [existing('1', { title: 'Titulo viejo' })],
    );
    expect(plan.toUpdate).toEqual([
      { id: 'db-1', fields: expect.objectContaining({ title: 'A New Hope' }) },
    ]);
    expect(plan.summary.updated).toBe(1);
  });

  it('no hace nada con las que ya coinciden', () => {
    const plan = computeSyncPlan([external('1')], [existing('1')]);
    expect(plan.toCreate).toEqual([]);
    expect(plan.toUpdate).toEqual([]);
    expect(plan.summary.unchanged).toBe(1);
  });

  it('ignora las bloqueadas aunque tengan diferencias', () => {
    const plan = computeSyncPlan(
      [external('1', { title: 'Nuevo' })],
      [existing('1', { syncLocked: true })],
    );
    expect(plan.toUpdate).toEqual([]);
    expect(plan.summary.skippedLocked).toBe(1);
  });

  it('no revive ni actualiza las borradas', () => {
    const plan = computeSyncPlan(
      [external('1', { title: 'Nuevo' })],
      [existing('1', { deleted: true })],
    );
    expect(plan.toCreate).toEqual([]);
    expect(plan.toUpdate).toEqual([]);
    expect(plan.summary.skippedDeleted).toBe(1);
  });

  it('cuenta pero no toca las que ya no están en la fuente', () => {
    const plan = computeSyncPlan(
      [external('1')],
      [existing('1'), existing('9')],
    );
    expect(plan.summary.missingInSource).toBe(1);
    expect(plan.toUpdate).toEqual([]);
  });

  it('ignora los ids duplicados en la fuente', () => {
    const plan = computeSyncPlan(
      [external('1'), external('1', { title: 'otro' })],
      [],
    );
    expect(plan.toCreate).toHaveLength(1);
    expect(plan.toCreate[0]!.title).toBe('Film 1');
  });

  it('detecta cambios en campos nulos', () => {
    const plan = computeSyncPlan(
      [external('1', { openingCrawl: null })],
      [existing('1')],
    );
    expect(plan.summary.updated).toBe(1);
  });
});
