import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { IsCalendarDate } from './is-calendar-date.validator.js';

export class CreateMovieDto {
  @ApiProperty({ example: 'The Mandalorian: The Movie', maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  // `number | null` y `string | null` llegan a Swagger como `Object` (la
  // metadata de TypeScript no representa uniones): el tipo va explícito.
  @ApiPropertyOptional({
    type: 'integer',
    example: 7,
    minimum: 1,
    nullable: true,
  })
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
  @IsCalendarDate()
  releaseDate: string;

  @ApiPropertyOptional({
    type: String,
    example: 'A long time ago...',
    maxLength: 10_000,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  openingCrawl?: string | null;
}
