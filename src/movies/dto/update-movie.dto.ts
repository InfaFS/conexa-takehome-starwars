import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { IsCalendarDate } from './is-calendar-date.validator.js';

/** "Puede omitirse, pero no ser null": `@IsOptional()` dejaría pasar `null`. */
const IfPresent = () => ValidateIf((_object, value) => value !== undefined);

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
