import { MoviesSyncRepository } from '../src/movies-sync/movies-sync.repository.js';
import { computeSyncPlan } from '../src/movies-sync/sync-plan.js';
import { swapiFilm } from './support/fake-movies-source.js';
import { createTestApp, type TestContext } from './support/test-app.js';

interface MovieBody {
  id: string;
  externalId: string | null;
  title: string;
  syncLocked: boolean;
}

describe('Sincronización con SWAPI (e2e)', () => {
  let ctx: TestContext;
  let admin: string;
  let regular: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await ctx.adminToken();
    regular = await ctx.signup('leia@rebellion.org');
  });

  afterAll(() => ctx.close());

  const sync = () =>
    ctx.http().post('/movies/sync').set('authorization', admin);
  /** Estado de las películas activas, leído de la base (el listado de la API es un resumen). */
  const list = async (): Promise<MovieBody[]> =>
    ctx.db.query(`
      SELECT id, external_id AS "externalId", title, sync_locked AS "syncLocked", updated_at AS "updatedAt"
      FROM movies WHERE deleted_at IS NULL ORDER BY id`);
  const byExternalId = async (externalId: string) =>
    (await list()).find((movie) => movie.externalId === externalId);

  it('importa las películas de la fuente y es idempotente', async () => {
    ctx.source.movies = [swapiFilm('1'), swapiFilm('2'), swapiFilm('3')];

    const first = await sync().expect(200);
    expect(first.body).toEqual({
      created: 3,
      updated: 0,
      unchanged: 0,
      skippedLocked: 0,
      skippedDeleted: 0,
      missingInSource: 0,
    });
    expect((await list()).filter((m) => m.externalId)).toHaveLength(3);

    const second = await sync().expect(200);
    expect(second.body).toMatchObject({ created: 0, unchanged: 3 });
    expect((await list()).filter((m) => m.externalId)).toHaveLength(3);
  });

  it('actualiza las películas que cambiaron en la fuente', async () => {
    ctx.source.movies = [
      swapiFilm('1', { title: 'A New Hope' }),
      swapiFilm('2'),
      swapiFilm('3'),
    ];
    const { body } = await sync().expect(200);
    expect(body).toMatchObject({ updated: 1, unchanged: 2 });
    expect((await byExternalId('1'))?.title).toBe('A New Hope');
  });

  it('editar sin bloquear: la próxima sincronización sobrescribe la edición', async () => {
    const movie = (await byExternalId('2'))!;
    const { body: edited } = await ctx
      .http()
      .patch(`/movies/${movie.id}`)
      .set('authorization', admin)
      .send({ title: 'Editada sin bloquear' })
      .expect(200);
    expect(edited.syncLocked).toBe(false);
    expect(edited.warnings).toEqual([
      expect.stringContaining('la próxima sincronización sobrescribirá'),
    ]);

    const { body } = await sync().expect(200);
    expect(body).toMatchObject({ updated: 1, skippedLocked: 0 });
    expect((await byExternalId('2'))?.title).toBe('Film 2');
  });

  it('editar con syncLocked: true bloquea la película y el sync no pisa la edición', async () => {
    const movie = (await byExternalId('2'))!;
    const { body: edited } = await ctx
      .http()
      .patch(`/movies/${movie.id}`)
      .set('authorization', admin)
      .send({ title: 'Corregida por un admin', syncLocked: true })
      .expect(200);
    expect(edited.syncLocked).toBe(true);
    expect(edited.warnings).toEqual([]);

    ctx.source.movies = [
      swapiFilm('1', { title: 'A New Hope' }),
      swapiFilm('2', { title: 'Cambio en SWAPI' }),
      swapiFilm('3'),
    ];
    const { body } = await sync().expect(200);
    expect(body).toMatchObject({ skippedLocked: 1 });
    expect((await byExternalId('2'))?.title).toBe('Corregida por un admin');
  });

  it('una edición posterior sin syncLocked mantiene el bloqueo', async () => {
    const movie = (await byExternalId('2'))!;
    const { body: edited } = await ctx
      .http()
      .patch(`/movies/${movie.id}`)
      .set('authorization', admin)
      .send({ director: 'Otro director' })
      .expect(200);
    expect(edited.syncLocked).toBe(true);
  });

  it('al desbloquearla vuelve a sincronizarse', async () => {
    const movie = (await byExternalId('2'))!;
    await ctx
      .http()
      .patch(`/movies/${movie.id}`)
      .set('authorization', admin)
      .send({ syncLocked: false })
      .expect(200);
    await sync().expect(200);
    expect((await byExternalId('2'))?.title).toBe('Cambio en SWAPI');
  });

  it('no revive una película borrada', async () => {
    const movie = (await byExternalId('3'))!;
    await ctx
      .http()
      .delete(`/movies/${movie.id}`)
      .set('authorization', admin)
      .expect(204);

    const { body } = await sync().expect(200);
    expect(body).toMatchObject({ created: 0, skippedDeleted: 1 });
    expect(await byExternalId('3')).toBeUndefined();
  });

  it('no toca las películas que desaparecen de la fuente', async () => {
    ctx.source.movies = [
      swapiFilm('2', { title: 'Cambio en SWAPI' }),
      swapiFilm('3'),
    ];
    const { body } = await sync().expect(200);
    expect(body).toMatchObject({ missingInSource: 1 });
    expect((await byExternalId('1'))?.title).toBe('A New Hope');
  });

  it('no modifica las películas creadas a mano', async () => {
    const { body: manual } = await ctx
      .http()
      .post('/movies')
      .set('authorization', admin)
      .send({
        title: 'Manual',
        director: 'D',
        producer: 'P',
        releaseDate: '2020-01-01',
      })
      .expect(201);
    await sync().expect(200);
    expect((await list()).find((m) => m.id === manual.id)?.title).toBe(
      'Manual',
    );
  });

  it('si una película se bloquea entre el plan y la escritura, no se pisa y el resumen lo refleja', async () => {
    const repository = ctx.app.get(MoviesSyncRepository);
    const target = (await byExternalId('2'))!;
    ctx.source.movies = [
      swapiFilm('2', { title: 'Nuevo título 2' }),
      swapiFilm('3'),
    ];

    // Se calcula el plan como lo haría el sync...
    const plan = computeSyncPlan(
      await ctx.source.fetchAll(),
      await repository.findAllSynced(),
    );
    expect(plan.toUpdate.map((u) => u.id)).toContain(target.id);

    // ...pero antes de aplicarlo, un admin bloquea la película.
    await ctx.db.query(`UPDATE movies SET sync_locked = true WHERE id = $1`, [
      target.id,
    ]);

    const applied = await repository.apply(plan);
    expect(applied).toMatchObject({ updated: 0, skippedLocked: 1 });
    const [row] = await ctx.db.query(`SELECT title FROM movies WHERE id = $1`, [
      target.id,
    ]);
    expect(row.title).toBe('Cambio en SWAPI');
  });

  it('si la fuente falla responde 502 y no modifica nada', async () => {
    const before = await list();
    ctx.source.failure = 'SWAPI caído';
    const { body } = await sync().expect(502);
    expect(body.message).toBe('SWAPI caído');
    ctx.source.failure = null;
    expect(await list()).toEqual(before);
  });

  it('solo los administradores pueden sincronizar', async () => {
    await ctx
      .http()
      .post('/movies/sync')
      .set('authorization', regular)
      .expect(403);
  });
});
