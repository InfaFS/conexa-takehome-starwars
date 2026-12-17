/* oxlint-disable typescript/unbound-method -- los handlers se usan solo como identidad, nunca se invocan. */
import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  NotFoundException,
} from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { Permission } from '../authorization/permissions.js';
import { MoviesController } from '../movies/movies.controller.js';
import { COMMENTARY, factionFor } from './factions.js';
import { ForceCommentaryInterceptor } from './force-commentary.interceptor.js';
import { SAGA, sagaFilmId } from './saga.js';

const fromController = { fromController: true };
const next: CallHandler = { handle: () => of(fromController) };

function contextFor(
  handler: unknown,
  permissions: string[],
  params: Record<string, string> = {},
): ExecutionContext {
  const request = { permissions: new Set(permissions), params };
  return {
    getHandler: () => handler,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

const interceptor = new ForceCommentaryInterceptor();
const run = (context: ExecutionContext) =>
  firstValueFrom(interceptor.intercept(context, next));
const list = MoviesController.prototype.list;
const findOne = MoviesController.prototype.findOne;

describe('ForceCommentaryInterceptor', () => {
  it('sin permiso de facción deja pasar al controller', async () => {
    await expect(run(contextFor(list, [Permission.MoviesList]))).resolves.toBe(
      fromController,
    );
  });

  it('no toca otros handlers aunque tenga el permiso', async () => {
    await expect(
      run(
        contextFor(MoviesController.prototype.create, [
          Permission.MoviesJediCommentary,
        ]),
      ),
    ).resolves.toBe(fromController);
  });

  it('listado Jedi: la saga en memoria, con comentario y sin metadatos de sync', async () => {
    const body = (await run(
      contextFor(list, [Permission.MoviesJediCommentary]),
    )) as Record<string, unknown>[];
    expect(body).toHaveLength(9);
    expect(body[0]).toEqual({
      id: sagaFilmId(4),
      title: 'A New Hope',
      episodeId: 4,
      releaseDate: '1977-05-25',
      director: 'George Lucas',
      comment: COMMENTARY.jedi[4],
    });
  });

  it('detalle Sith con el id del listado', async () => {
    await expect(
      run(
        contextFor(findOne, [Permission.MoviesSithCommentary], {
          id: sagaFilmId(2),
        }),
      ),
    ).resolves.toMatchObject({
      title: 'Attack of the Clones',
      comment: expect.stringMatching(/sand/),
    });
  });

  it('detalle: 400 si el id no es un UUID y 404 si no es de la saga', async () => {
    const jedi = [Permission.MoviesJediCommentary];
    expect(() =>
      interceptor.intercept(contextFor(findOne, jedi, { id: 'abc' }), next),
    ).toThrow(BadRequestException);
    expect(() =>
      interceptor.intercept(
        contextFor(findOne, jedi, {
          id: '00000000-0000-4000-8000-000000000000',
        }),
        next,
      ),
    ).toThrow(NotFoundException);
  });
});

describe('factionFor', () => {
  it('con los dos permisos gana Sith (the dark side is stronger)', () => {
    expect(
      factionFor(
        new Set([
          Permission.MoviesJediCommentary,
          Permission.MoviesSithCommentary,
        ]),
      ),
    ).toBe('sith');
  });

  it('cada facción comenta los 9 episodios de la saga', () => {
    for (const faction of ['jedi', 'sith'] as const) {
      for (const film of SAGA) {
        expect(COMMENTARY[faction][film.episodeId as 1]).toMatch(/\S/);
      }
    }
  });
});
