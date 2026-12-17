import { Permission } from '../src/authorization/permissions.js';
import { sagaFilmId } from '../src/easter-eggs/saga.js';
import { createTestApp, type TestContext } from './support/test-app.js';

describe('Easter egg: comentarios Jedi y Sith (e2e)', () => {
  let ctx: TestContext;
  let luke: string;
  let anakin: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    luke = await ctx.login('luke@skywalker.com', 'IAmAJedi1!');
    anakin = await ctx.login('anakin@skywalker.com', 'IHateSand1!');
  });

  afterAll(() => ctx.close());

  const get = (path: string, token: string) =>
    ctx.http().get(path).set('Authorization', token);

  it('los usuarios del seed tienen su rol y el permiso de su facción', async () => {
    const me = async (token: string) => (await get('/auth/me', token)).body;
    await expect(me(luke)).resolves.toMatchObject({
      role: 'JEDI',
      permissions: expect.arrayContaining([Permission.MoviesJediCommentary]),
    });
    await expect(me(anakin)).resolves.toMatchObject({ role: 'SITH' });
    await ctx.login('yoda@dagobah.com', 'DoOrDoNot1!');
  });

  it('un Jedi ve la saga desde memoria aunque la base esté vacía', async () => {
    const [{ count }] = await ctx.db.query<{ count: string }[]>(
      'SELECT count(*) FROM movies',
    );
    expect(count).toBe('0');

    const { body } = await get('/movies', luke).expect(200);
    expect(body).toHaveLength(9);
    expect(body[0]).toMatchObject({
      title: 'A New Hope',
      comment: expect.stringMatching(/Use the Force/),
    });
  });

  it('un Sith ve el detalle con su comentario, usando el id del listado', async () => {
    const { body } = await get(`/movies/${sagaFilmId(5)}`, anakin).expect(200);
    expect(body).toMatchObject({ title: 'The Empire Strikes Back' });
    expect(body.comment).toMatch(/I am your father/);
    expect(body).not.toHaveProperty('externalId');
  });

  it('el detalle valida el id: 400 si no es UUID, 404 si no es de la saga', async () => {
    await get('/movies/abc', luke).expect(400);
    await get('/movies/00000000-0000-4000-8000-000000000000', luke).expect(404);
  });

  it('no pueden escribir: los guards se aplican antes que el easter egg', async () => {
    await ctx
      .http()
      .post('/movies')
      .set('Authorization', luke)
      .send({
        title: 'Episode X',
        director: 'Luke',
        producer: 'Luke',
        releaseDate: '2030-01-01',
      })
      .expect(403);
  });

  it('un usuario común y el admin siguen leyendo la base', async () => {
    for (const token of [
      await ctx.signup('han@rebellion.org'),
      await ctx.adminToken(),
    ]) {
      const { body } = await get('/movies', token).expect(200);
      expect(body).toEqual([]);
    }
  });

  it('decide el permiso, no el rol: dárselo a REGULAR cambia lo que ve', async () => {
    const leia = await ctx.signup('leia@rebellion.org');
    await ctx.db.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM roles r, permissions p
      WHERE r.name = 'REGULAR' AND p.code = 'movies:sith-commentary'`);
    try {
      const { body } = await get('/movies', leia).expect(200);
      expect(body[0].comment).toMatch(/exhaust port/);
    } finally {
      await ctx.db.query(`
        DELETE FROM role_permissions
        WHERE permission_id = (SELECT id FROM permissions WHERE code = 'movies:sith-commentary')
          AND role_id = (SELECT id FROM roles WHERE name = 'REGULAR')`);
    }
  });
});
