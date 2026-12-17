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
import { RequirePermissions } from '../common/decorators/auth.decorators.js';
import { ErrorResponseDto } from '../common/dto/error-response.dto.js';
import {
  CreateMovieDto,
  MovieResponseDto,
  UpdateMovieDto,
} from './dto/movie.dto.js';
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
    description: 'Permiso: `movies:list`.',
  })
  @ApiOkResponse({ type: [MovieResponseDto] })
  list(): Promise<Movie[]> {
    return this.movies.list();
  }

  @Get(':id')
  @RequirePermissions(Permission.MoviesRead)
  @ApiOperation({
    summary: 'Detalle de una película',
    description:
      'Permiso: `movies:read`. Por consigna, solo los usuarios regulares lo tienen asignado.',
  })
  @MovieIdParam()
  @ApiOkResponse({ type: MovieResponseDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'El id no es un UUID',
  })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<Movie> {
    return this.movies.findOne(id);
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
      'Permiso: `movies:update`. Para que la sincronización con SWAPI no sobrescriba la edición, enviar `syncLocked: true`; si se omite, el bloqueo queda como estaba.',
  })
  @MovieIdParam()
  @ApiOkResponse({ type: MovieResponseDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Datos inválidos',
  })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateMovieDto,
  ): Promise<Movie> {
    return this.movies.update(id, body);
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
