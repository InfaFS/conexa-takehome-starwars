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
  @ApiPropertyOptional({ example: 'Star Wars: A New Hope', maxLength: 255 })
  @IfPresent()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title?: string;

  // `number | null` y `string | null` llegan a Swagger como `Object` (la
  // metadata de TypeScript no representa uniones): el tipo va explícito.
  @ApiPropertyOptional({
    type: 'integer',
    example: 4,
    minimum: 1,
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  episodeId?: number | null;

  @ApiPropertyOptional({ example: 'George Lucas', maxLength: 255 })
  @IfPresent()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  director?: string;

  @ApiPropertyOptional({ example: 'Gary Kurtz, Rick McCallum', maxLength: 255 })
  @IfPresent()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  producer?: string;

  @ApiPropertyOptional({
    example: '1977-05-25',
    description: 'Fecha en formato YYYY-MM-DD',
  })
  @IfPresent()
  @IsString()
  @IsCalendarDate()
  releaseDate?: string;

  @ApiPropertyOptional({
    type: String,
    example: 'It is a period of civil war...',
    maxLength: 10_000,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  openingCrawl?: string | null;

  @ApiPropertyOptional({
    example: true,
    description:
      'Excluye (`true`) o reincorpora (`false`) la película en la sincronización con SWAPI. ' +
      'Si se omite, el bloqueo queda como estaba: editar una película de SWAPI sin bloquearla ' +
      'implica que la próxima sincronización la sobrescriba.',
  })
  @IfPresent()
  @IsBoolean()
  syncLocked?: boolean;
}
