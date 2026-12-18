import { ADMIN, createTestApp, type TestContext } from './support/test-app.js';

describe('Auth (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(() => ctx.close());

  describe('POST /auth/signup', () => {
    it('registra un usuario con rol REGULAR y no expone la contraseña', async () => {
      const { body } = await ctx
        .http()
        .post('/auth/signup')
        .send({ email: 'Luke@Rebellion.org', password: 'MayTheForce1' })
        .expect(201);
      expect(body).toEqual({
        id: expect.any(String),
        email: 'luke@rebellion.org',
        role: 'REGULAR',
        createdAt: expect.any(String),
      });
    });

    it('responde 409 si el email ya existe, sin importar mayúsculas', async () => {
      await ctx
        .http()
        .post('/auth/signup')
        .send({ email: 'LUKE@rebellion.org', password: 'MayTheForce1' })
        .expect(409);
    });

    it('valida el body y rechaza campos desconocidos (no se puede elegir el rol)', async () => {
      const { body } = await ctx
        .http()
        .post('/auth/signup')
        .send({ email: 'no-es-email', password: '123', role: 'ADMIN' })
        .expect(400);
      expect(body.message).toEqual(
        expect.arrayContaining([
          'property role should not exist',
          'email debe ser un email válido',
          'password debe tener al menos 8 caracteres',
        ]),
      );
    });
  });

  describe('POST /auth/login', () => {
    it('devuelve un token de acceso (200, no 201)', async () => {
      const { body } = await ctx
        .http()
        .post('/auth/login')
        .send({ email: 'luke@rebellion.org', password: 'MayTheForce1' })
        .expect(200);
      expect(body).toEqual({
        accessToken: expect.any(String),
        tokenType: 'Bearer',
        expiresIn: '15m',
      });
    });

    it('responde lo mismo para contraseña incorrecta y para email inexistente', async () => {
      const wrongPassword = await ctx
        .http()
        .post('/auth/login')
        .send({ email: 'luke@rebellion.org', password: 'incorrecta' })
        .expect(401);
      const unknownEmail = await ctx
        .http()
        .post('/auth/login')
        .send({ email: 'nadie@rebellion.org', password: 'incorrecta' })
        .expect(401);
      expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
    });
  });

  describe('GET /auth/me', () => {
    it('devuelve el usuario con su rol y sus permisos', async () => {
      const token = await ctx.adminToken();
      const { body } = await ctx
        .http()
        .get('/auth/me')
        .set('authorization', token)
        .expect(200);
      expect(body).toMatchObject({ email: ADMIN.email, role: 'ADMIN' });
      expect(body.permissions).toEqual([
        'movies:create',
        'movies:delete',
        'movies:list',
        'movies:sync',
        'movies:sync-metadata',
        'movies:update',
      ]);
    });

    it('responde 401 sin token, con un token inválido o con otro esquema', async () => {
      await ctx.http().get('/auth/me').expect(401);
      await ctx
        .http()
        .get('/auth/me')
        .set('authorization', 'Bearer basura')
        .expect(401);
      await ctx
        .http()
        .get('/auth/me')
        .set('authorization', 'Basic abc')
        .expect(401);
    });

    it('un usuario eliminado deja de poder usar su token', async () => {
      const token = await ctx.signup('borrame@rebellion.org');
      await ctx.db.query(
        `DELETE FROM users WHERE email = 'borrame@rebellion.org'`,
      );
      await ctx.http().get('/auth/me').set('authorization', token).expect(401);
    });
  });

  it('las respuestas de error tienen un formato uniforme', async () => {
    const { body } = await ctx.http().get('/auth/me').expect(401);
    expect(body).toEqual({
      statusCode: 401,
      error: 'UNAUTHORIZED',
      message: expect.any(String),
      path: '/auth/me',
      timestamp: expect.any(String),
    });
  });

  it('expone la bienvenida, health, readiness y la documentación sin autenticación', async () => {
    await ctx.http().get('/').expect(200, {
      status: 'ok',
      message: 'Welcome to a galaxy far, far away...',
      docs: '/docs',
    });
    await ctx.http().get('/health').expect(200, { status: 'ok' });
    await ctx.http().get('/ready').expect(200);
    const { body } = await ctx.http().get('/docs-json').expect(200);
    expect(Object.keys(body.paths)).toEqual(
      expect.arrayContaining([
        '/auth/signup',
        '/auth/login',
        '/movies',
        '/movies/{id}',
        '/movies/sync',
      ]),
    );
  });
});
