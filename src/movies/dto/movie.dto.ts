import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { IsCalendarDate } from './is-calendar-date.validator.js';

/** "Puede omitirse, pero no ser null": `@IsOptional()` dejaría pasar `null`. */
const IfPresent = () => ValidateIf((_object, value) => value !== undefined);

export class CreateMovieDto {
  @ApiProperty({ example: 'The Mandalorian: The Movie', maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @ApiPropertyOptional({ example: 7, minimum: 1, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  episodeId?: number | null;

  @ApiProperty({ example: 'Jon Favreau', maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  director: string;

  @ApiProperty({ example: 'Kathleen Kennedy', maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  producer: string;

  @ApiProperty({
    example: '2026-05-22',
    description: 'Fecha en formato YYYY-MM-DD',
  })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'releaseDate debe tener el formato YYYY-MM-DD',
  })
  @IsCalendarDate()
  releaseDate: string;

  @ApiPropertyOptional({
    example: 'A long time ago...',
    maxLength: 10_000,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  openingCrawl?: string | null;
}

export class UpdateMovieDto {
  @ApiPropertyOptional({ maxLength: 255 })
  @IfPresent()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title?: string;

  @ApiPropertyOptional({ minimum: 1, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  episodeId?: number | null;

  @ApiPropertyOptional({ maxLength: 255 })
  @IfPresent()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  director?: string;

  @ApiPropertyOptional({ maxLength: 255 })
  @IfPresent()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  producer?: string;

  @ApiPropertyOptional({
    example: '2026-05-22',
    description: 'Fecha en formato YYYY-MM-DD',
  })
  @IfPresent()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'releaseDate debe tener el formato YYYY-MM-DD',
  })
  @IsCalendarDate()
  releaseDate?: string;

  @ApiPropertyOptional({ maxLength: 10_000, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  openingCrawl?: string | null;

  @ApiPropertyOptional({
    description:
      'Excluye (`true`) o reincorpora (`false`) la película en la sincronización con SWAPI. ' +
      'Si se omite, el bloqueo queda como estaba: editar una película de SWAPI sin bloquearla ' +
      'implica que la próxima sincronización la sobrescriba.',
  })
  @IfPresent()
  @IsBoolean()
  syncLocked?: boolean;
}

export class MovieResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'A New Hope' })
  title: string;

  @ApiProperty({ example: 4, nullable: true, type: Number })
  episodeId: number | null;

  @ApiProperty({ example: 'George Lucas' })
  director: string;

  @ApiProperty({ example: 'Gary Kurtz, Rick McCallum' })
  producer: string;

  @ApiProperty({ example: '1977-05-25' })
  releaseDate: string;

  @ApiProperty({
    example: 'It is a period of civil war...',
    nullable: true,
    type: String,
  })
  openingCrawl: string | null;

  @ApiProperty({
    example: '1',
    nullable: true,
    type: String,
    description: 'Id en SWAPI. `null` si la creó un admin.',
  })
  externalId: string | null;

  @ApiProperty({
    description: '`true` = la sincronización con SWAPI no la modifica',
  })
  syncLocked: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
