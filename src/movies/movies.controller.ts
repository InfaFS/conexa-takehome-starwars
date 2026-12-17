import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Permission } from '../authorization/permissions.js';
import {
  CurrentPermissions,
  RequirePermissions,
} from '../authorization/access.decorators.js';
import { ErrorResponseDto } from '../common/dto/error-response.dto.js';
import { CreateMovieDto } from './dto/create-movie.dto.js';
import {
  MovieDetailDto,
  MovieListItemDto,
  MovieResponseDto,
  UpdateMovieResponseDto,
} from './dto/movie-responses.dto.js';
import { UpdateMovieDto } from './dto/update-movie.dto.js';
import {
  type MovieDetail,
  type MovieListItem,
  toMovieDetail,
  toMovieListItem,
} from './movie.mappers.js';
import type { Movie } from './movie.model.js';
import { MoviesService } from './movies.service.js';

const MovieIdParam = () => ApiParam({ name: 'id', format: 'uuid' });

@ApiTags('movies')
@Controller('movies')
export class MoviesController {
  constructor(private readonly movies: MoviesService) {}

  @Get()
  @RequirePermissions(Permission.MoviesList)
  @ApiOperation({
    summary: 'Listar películas',
    description:
      'Permiso: `movies:list`. Devuelve solo los datos principales de cada película; ' +
      'el resto está en el detalle (`GET /movies/:id`). Con el permiso `movies:sync-metadata` ' +
      '(ADMIN), cada ítem incluye además `externalId` y `syncLocked`.',
  })
  @ApiOkResponse({ type: [MovieListItemDto] })
  async list(
    @CurrentPermissions() permissions: ReadonlySet<string>,
  ): Promise<MovieListItem[]> {
    const includeSyncMetadata = permissions.has(Permission.MoviesSyncMetadata);
    return (await this.movies.list()).map((movie) =>
      toMovieListItem(movie, includeSyncMetadata),
    );
  }

  @Get(':id')
  @RequirePermissions(Permission.MoviesRead)
  @ApiOperation({
    summary: 'Detalle de una película',
    description:
      'Permiso: `movies:read`. Por consigna, solo los usuarios regulares lo tienen asignado.',
  })
  @MovieIdParam()
  @ApiOkResponse({ type: MovieDetailDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'El id no es un UUID',
  })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<MovieDetail> {
    return toMovieDetail(await this.movies.findOne(id));
  }

  @Post()
  @RequirePermissions(Permission.MoviesCreate)
  @ApiOperation({
    summary: 'Crear una película',
    description: 'Permiso: `movies:create`.',
  })
  @ApiCreatedResponse({ type: MovieResponseDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Datos inválidos',
  })
  create(@Body() body: CreateMovieDto): Promise<Movie> {
    return this.movies.create(body);
  }

  @Patch(':id')
  @RequirePermissions(Permission.MoviesUpdate)
  @ApiOperation({
    summary: 'Actualizar una película',
    description:
      'Permiso: `movies:update`. Para que la sincronización con SWAPI no sobrescriba la edición, enviar `syncLocked: true`; si se omite, el bloqueo queda como estaba. Si se edita una película de SWAPI sin bloquearla, la respuesta incluye un aviso en `warnings`.',
  })
  @MovieIdParam()
  @ApiOkResponse({ type: UpdateMovieResponseDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Datos inválidos',
  })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateMovieDto,
  ): Promise<UpdateMovieResponseDto> {
    const { movie, warnings } = await this.movies.update(id, body);
    return { ...movie, warnings };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(Permission.MoviesDelete)
  @ApiOperation({
    summary: 'Eliminar una película',
    description:
      'Permiso: `movies:delete`. Borrado lógico: la sincronización no vuelve a crearla.',
  })
  @MovieIdParam()
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.movies.remove(id);
  }
}
