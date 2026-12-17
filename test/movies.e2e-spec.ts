import { createTestApp, type TestContext } from './support/test-app.js';

const newMovie = {
  title: 'Rogue One',
  director: 'Gareth Edwards',
  producer: 'Kathleen Kennedy',
  releaseDate: '2016-12-16',
};

describe('Movies (e2e)', () => {
  let ctx: TestContext;
  let admin: string;
  let regular: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await ctx.adminToken();
    regular = await ctx.signup('han@rebellion.org');
  });

  afterAll(() => ctx.close());

  const createMovie = async (body: object = newMovie) =>
    (
      await ctx
        .http()
        .post('/movies')
        .set('authorization', admin)
        .send(body)
        .expect(201)
    ).body;

  describe('control de acceso por rol', () => {
    let movieId: string;

    beforeAll(async () => {
      movieId = (await createMovie()).id;
    });

    it.each([
      ['GET', '/movies'],
      ['GET', '/movies/00000000-0000-0000-0000-000000000000'],
      ['POST', '/movies'],
      ['PATCH', '/movies/00000000-0000-0000-0000-000000000000'],
      ['DELETE', '/movies/00000000-0000-0000-0000-000000000000'],
      ['POST', '/movies/sync'],
    ])('%s %s sin token responde 401', async (method, path) => {
      await ctx.http()[method.toLowerCase() as 'get'](path).expect(401);
    });

    it('ambos roles pueden listar', async () => {
      await ctx.http().get('/movies').set('authorization', regular).expect(200);
      await ctx.http().get('/movies').set('authorization', admin).expect(200);
    });

    it('solo los usuarios regulares ven el detalle (el admin recibe 403)', async () => {
      await ctx
        .http()
        .get(`/movies/${movieId}`)
        .set('authorization', regular)
        .expect(200);
      await ctx
        .http()
        .get(`/movies/${movieId}`)
        .set('authorization', admin)
        .expect(403);
    });

    it('un usuario regular no puede crear, actualizar, eliminar ni sincronizar', async () => {
      await ctx
        .http()
        .post('/movies')
        .set('authorization', regular)
        .send(newMovie)
        .expect(403);
      await ctx
        .http()
        .patch(`/movies/${movieId}`)
        .set('authorization', regular)
        .send({ title: 'x' })
        .expect(403);
      await ctx
        .http()
        .delete(`/movies/${movieId}`)
        .set('authorization', regular)
        .expect(403);
      await ctx
        .http()
        .post('/movies/sync')
        .set('authorization', regular)
        .expect(403);
    });

    it('los permisos se cambian en runtime desde la base, sin redeploy', async () => {
      const grantReadToAdmin = `
        INSERT INTO role_permissions (role_id, permission_id)
        SELECT r.id, p.id FROM roles r, permissions p
        WHERE r.name = 'ADMIN' AND p.code = 'movies:read'`;
      await ctx.db.query(grantReadToAdmin);
      await ctx
        .http()
        .get(`/movies/${movieId}`)
        .set('authorization', admin)
        .expect(200);

      await ctx.db.query(`
        DELETE FROM role_permissions
        WHERE role_id = (SELECT id FROM roles WHERE name = 'ADMIN')
          AND permission_id = (SELECT id FROM permissions WHERE code = 'movies:read')`);
      await ctx
        .http()
        .get(`/movies/${movieId}`)
        .set('authorization', admin)
        .expect(403);
    });
  });

  describe('metadatos de sincronización (externalId, syncLocked)', () => {
    let movieId: string;
    const syncMetadataPermission = (
      action: 'grant' | 'revoke',
      role: string,
    ) =>
      action === 'grant'
        ? ctx.db.query(
            `INSERT INTO role_permissions (role_id, permission_id)
             SELECT r.id, p.id FROM roles r, permissions p
             WHERE r.name = $1 AND p.code = 'movies:sync-metadata'`,
            [role],
          )
        : ctx.db.query(
            `DELETE FROM role_permissions
             WHERE role_id = (SELECT id FROM roles WHERE name = $1)
               AND permission_id = (SELECT id FROM permissions WHERE code = 'movies:sync-metadata')`,
            [role],
          );
    const listItem = async (token: string) => {
      const { body } = await ctx
        .http()
        .get('/movies')
        .set('authorization', token)
        .expect(200);
      return body.find((m: { id: string }) => m.id === movieId);
    };

    beforeAll(async () => {
      movieId = (await createMovie({ ...newMovie, title: 'Andor' })).id;
    });

    it('el admin (con movies:sync-metadata) los ve en el listado', async () => {
      expect(await listItem(admin)).toEqual({
        id: movieId,
        title: 'Andor',
        episodeId: null,
        releaseDate: '2016-12-16',
        director: 'Gareth Edwards',
        externalId: null,
        syncLocked: false,
      });
    });

    it('un usuario regular no los ve', async () => {
      const item = await listItem(regular);
      expect(item).not.toHaveProperty('externalId');
      expect(item).not.toHaveProperty('syncLocked');
    });

    it('el detalle nunca los incluye, aunque el rol tenga el permiso', async () => {
      await syncMetadataPermission('grant', 'REGULAR');
      try {
        const { body } = await ctx
          .http()
          .get(`/movies/${movieId}`)
          .set('authorization', regular)
          .expect(200);
        expect(body).not.toHaveProperty('externalId');
        expect(body).not.toHaveProperty('syncLocked');
        // Con el permiso, el regular sí los ve en el listado.
        expect(await listItem(regular)).toHaveProperty('syncLocked', false);
      } finally {
        await syncMetadataPermission('revoke', 'REGULAR');
      }
    });

    it('si se le quita el permiso al admin, deja de verlos', async () => {
      await syncMetadataPermission('revoke', 'ADMIN');
      try {
        expect(await listItem(admin)).not.toHaveProperty('externalId');
      } finally {
        await syncMetadataPermission('grant', 'ADMIN');
      }
    });
  });

  describe('CRUD', () => {
    it('crea una película', async () => {
      const movie = await createMovie({
        ...newMovie,
        episodeId: null,
        openingCrawl: 'Hope.',
      });
      expect(movie).toEqual({
        id: expect.any(String),
        externalId: null,
        syncLocked: false,
        title: 'Rogue One',
        episodeId: null,
        director: 'Gareth Edwards',
        producer: 'Kathleen Kennedy',
        releaseDate: '2016-12-16',
        openingCrawl: 'Hope.',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    });

    it('valida el body al crear', async () => {
      const { body } = await ctx
        .http()
        .post('/movies')
        .set('authorization', admin)
        .send({ title: '', releaseDate: '2016-02-30', episodeId: 0, extra: 1 })
        .expect(400);
      expect(body.message).toEqual(
        expect.arrayContaining([
          'property extra should not exist',
          'title should not be empty',
          'releaseDate debe ser una fecha válida con formato YYYY-MM-DD',
          'episodeId must not be less than 1',
        ]),
      );
    });

    it('el listado muestra solo los datos principales y el detalle, la película completa', async () => {
      const movie = await createMovie({
        ...newMovie,
        title: 'Solo',
        episodeId: 8,
        openingCrawl: 'Crawl',
      });
      const { body: list } = await ctx
        .http()
        .get('/movies')
        .set('authorization', regular)
        .expect(200);
      expect(list.find((m: { id: string }) => m.id === movie.id)).toEqual({
        id: movie.id,
        title: 'Solo',
        episodeId: 8,
        releaseDate: '2016-12-16',
        director: 'Gareth Edwards',
      });
      const { body: detail } = await ctx
        .http()
        .get(`/movies/${movie.id}`)
        .set('authorization', regular)
        .expect(200);
      const { externalId, syncLocked, ...expectedDetail } = movie;
      expect(externalId).toBeNull();
      expect(syncLocked).toBe(false);
      expect(detail).toEqual(expectedDetail);
    });

    it('actualiza parcialmente y rechaza null en campos obligatorios', async () => {
      const movie = await createMovie();
      const { body } = await ctx
        .http()
        .patch(`/movies/${movie.id}`)
        .set('authorization', admin)
        .send({ title: 'Rogue One: A Star Wars Story', openingCrawl: null })
        .expect(200);
      expect(body).toMatchObject({
        title: 'Rogue One: A Star Wars Story',
        director: 'Gareth Edwards',
      });
      // El bloqueo solo cambia si se envía syncLocked.
      expect(body.syncLocked).toBe(false);

      await ctx
        .http()
        .patch(`/movies/${movie.id}`)
        .set('authorization', admin)
        .send({ title: null })
        .expect(400);
      await ctx
        .http()
        .patch(`/movies/${movie.id}`)
        .set('authorization', admin)
        .send({})
        .expect(400);
    });

    it('elimina con soft delete: desaparece de la API pero la fila queda', async () => {
      const movie = await createMovie();
      await ctx
        .http()
        .delete(`/movies/${movie.id}`)
        .set('authorization', admin)
        .expect(204);
      await ctx
        .http()
        .get(`/movies/${movie.id}`)
        .set('authorization', regular)
        .expect(404);
      await ctx
        .http()
        .delete(`/movies/${movie.id}`)
        .set('authorization', admin)
        .expect(404);
      await ctx
        .http()
        .patch(`/movies/${movie.id}`)
        .set('authorization', admin)
        .send({ title: 'x' })
        .expect(404);

      const [row] = await ctx.db.query(
        `SELECT deleted_at FROM movies WHERE id = $1`,
        [movie.id],
      );
      expect(row.deleted_at).not.toBeNull();
    });

    it('responde 400 con un id que no es UUID y 404 con uno inexistente', async () => {
      await ctx
        .http()
        .get('/movies/no-es-uuid')
        .set('authorization', regular)
        .expect(400);
      await ctx
        .http()
        .get('/movies/00000000-0000-0000-0000-000000000000')
        .set('authorization', regular)
        .expect(404);
    });

    it('encuentra una película insertada directamente en la base (fuera de la caché)', async () => {
      const [{ id }] = await ctx.db.query(`
        INSERT INTO movies (title, director, producer, release_date)
        VALUES ('Insertada a mano', 'X', 'Y', '2020-01-01') RETURNING id`);
      await ctx
        .http()
        .get(`/movies/${id}`)
        .set('authorization', regular)
        .expect(200);
    });
  });
});
