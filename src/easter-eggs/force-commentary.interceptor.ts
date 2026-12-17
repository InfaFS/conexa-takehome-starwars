import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  NotFoundException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import { type Observable, of } from 'rxjs';
import { toMovieDetail, toMovieListItem } from '../movies/movie.mappers.js';
import type { Movie } from '../movies/movie.model.js';
import { MoviesController } from '../movies/movies.controller.js';
import { COMMENTARY, type Faction, factionFor } from './factions.js';
import { type Episode, SAGA } from './saga.js';

type Kind = 'list' | 'detail';

/**
 * Easter egg (ADR 0005). Si quien lee películas tiene un permiso de
 * comentarios de facción, responde la saga desde memoria con el comentario de
 * esa facción y no llama al controller. Corre después de los guards: la
 * autenticación y los permisos de cada ruta se aplican igual que siempre.
 *
 * `movies` no sabe que esto existe. Los handlers se identifican por
 * referencia (no por ruta en texto), así que un cambio de path no lo rompe.
 */
@Injectable()
export class ForceCommentaryInterceptor implements NestInterceptor {
  // Solo se comparan por identidad con context.getHandler(); nunca se invocan.
  private readonly handlers = new Map<unknown, Kind>([
    // oxlint-disable-next-line typescript/unbound-method
    [MoviesController.prototype.list, 'list'],
    // oxlint-disable-next-line typescript/unbound-method
    [MoviesController.prototype.findOne, 'detail'],
  ]);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const kind = this.handlers.get(context.getHandler());
    if (!kind) return next.handle();

    const request = context.switchToHttp().getRequest<{
      permissions?: ReadonlySet<string>;
      params: Record<string, string>;
    }>();
    const faction = factionFor(request.permissions ?? new Set());
    if (!faction) return next.handle();

    if (kind === 'list') {
      return of(
        SAGA.map((film) => ({
          ...toMovieListItem(film, false),
          comment: commentOn(film, faction),
        })),
      );
    }

    // Los pipes del controller (ParseUUIDPipe) no llegan a correr: se valida acá igual.
    const { id } = request.params;
    if (!isUUID(id)) {
      throw new BadRequestException('Validation failed (uuid is expected)');
    }
    const film = SAGA.find((candidate) => candidate.id === id);
    if (!film) {
      throw new NotFoundException(
        'These are not the movies you are looking for',
      );
    }
    return of({ ...toMovieDetail(film), comment: commentOn(film, faction) });
  }
}

function commentOn(film: Movie, faction: Faction): string {
  return COMMENTARY[faction][film.episodeId as Episode];
}
