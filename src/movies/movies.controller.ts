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
  ApiCreatedResponse,
  ApiNoContentResponse,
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
import { ApiErrorResponse } from '../common/swagger/api-error-response.js';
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
  @ApiErrorResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'El id no es un UUID',
    message: 'Validation failed (uuid is expected)',
    path: '/movies/abc',
  })
  @ApiErrorResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No existe o fue eliminada',
    message: 'Película no encontrada',
    path: '/movies/5a6a0000-0000-4000-8000-000000000004',
  })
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
  @ApiErrorResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Datos inválidos',
    message: [
      'title should not be empty',
      'releaseDate debe ser una fecha válida con formato YYYY-MM-DD',
    ],
    path: '/movies',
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
  @ApiErrorResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Datos inválidos, body vacío o id que no es UUID',
    message: 'Enviá al menos un campo para actualizar',
    path: '/movies/5a6a0000-0000-4000-8000-000000000004',
  })
  @ApiErrorResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No existe o fue eliminada',
    message: 'Película no encontrada',
    path: '/movies/5a6a0000-0000-4000-8000-000000000004',
  })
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
  @ApiErrorResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No existe o fue eliminada',
    message: 'Película no encontrada',
    path: '/movies/5a6a0000-0000-4000-8000-000000000004',
  })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.movies.remove(id);
  }
}
