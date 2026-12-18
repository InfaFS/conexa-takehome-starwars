import {
  BadGatewayException,
  ConflictException,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { Permission } from '../authorization/permissions.js';
import { RequirePermissions } from '../authorization/access.decorators.js';
import { ApiErrorResponse } from '../common/swagger/api-error-response.js';
import { MoviesSourceError } from './movies-source.js';
import {
  MoviesSyncService,
  SyncInProgressError,
} from './movies-sync.service.js';
import type { SyncSummary } from './sync-plan.js';

class SyncSummaryDto implements SyncSummary {
  @ApiProperty({ description: 'Películas nuevas importadas' })
  created: number;
  @ApiProperty({ description: 'Películas actualizadas con los datos de SWAPI' })
  updated: number;
  @ApiProperty({ description: 'Películas que ya estaban al día' })
  unchanged: number;
  @ApiProperty({ description: 'Ignoradas por tener `syncLocked = true`' })
  skippedLocked: number;
  @ApiProperty({ description: 'Ignoradas por estar borradas (no se reviven)' })
  skippedDeleted: number;
  @ApiProperty({
    description:
      'Películas importadas que ya no aparecen en SWAPI (no se modifican)',
  })
  missingInSource: number;
}

@ApiTags('movies')
@Controller('movies')
export class MoviesSyncController {
  constructor(private readonly sync: MoviesSyncService) {}

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(Permission.MoviesSync)
  @ApiOperation({
    summary: 'Sincronizar películas con SWAPI',
    description:
      'Permiso: `movies:sync`. Crea las películas de SWAPI que faltan y actualiza las existentes, ' +
      'salvo las bloqueadas (`syncLocked`) o borradas. Ver docs/adr/0003-sincronizacion-swapi.md.',
  })
  @ApiOkResponse({ type: SyncSummaryDto })
  @ApiErrorResponse({
    status: HttpStatus.CONFLICT,
    description: 'Ya hay una sincronización en curso',
    message: 'Ya hay una sincronización en curso',
    path: '/movies/sync',
  })
  @ApiErrorResponse({
    status: HttpStatus.BAD_GATEWAY,
    description:
      'SWAPI falló o respondió algo inválido. No se aplica ningún cambio.',
    message: 'SWAPI respondió HTTP 503',
    path: '/movies/sync',
  })
  async run(): Promise<SyncSummary> {
    try {
      return await this.sync.sync('manual');
    } catch (error) {
      if (error instanceof SyncInProgressError)
        throw new ConflictException(error.message);
      if (error instanceof MoviesSourceError)
        throw new BadGatewayException(error.message);
      throw error;
    }
  }
}
