import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { MoviesSource } from '../../src/movies-sync/movies-source.js';
import { FakeMoviesSource } from './fake-movies-source.js';

export const ADMIN = { email: 'admin@test.io', password: 'Admin12345!' };

export interface TestContext {
  app: INestApplication<App>;
  http: () => ReturnType<typeof request>;
  source: FakeMoviesSource;
  db: DataSource;
  login: (email: string, password: string) => Promise<string>;
  signup: (email: string, password?: string) => Promise<string>;
  adminToken: () => Promise<string>;
  close: () => Promise<void>;
}

/**
 * Levanta la aplicación completa (mismos guards, pipes y filtros que en
 * producción) contra un Postgres real con el esquema recién migrado.
 * Solo se reemplaza SWAPI por un fake.
 */
export async function createTestApp(): Promise<TestContext> {
  const source = new FakeMoviesSource();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MoviesSource)
    .useValue(source)
    .compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>({
    logger: false,
  });
  configureApp(app);
  await app.init();

  const http = () => request(app.getHttpServer());

  const login = async (email: string, password: string) => {
    const response = await http()
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    return `Bearer ${response.body.accessToken as string}`;
  };

  const signup = async (email: string, password = 'MayTheForce1') => {
    await http().post('/auth/signup').send({ email, password }).expect(201);
    return login(email, password);
  };

  return {
    app,
    http,
    source,
    db: app.get(DataSource),
    login,
    signup,
    adminToken: () => login(ADMIN.email, ADMIN.password),
    close: () => app.close(),
  };
}
