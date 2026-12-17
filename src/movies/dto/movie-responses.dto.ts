import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';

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

export class UpdateMovieResponseDto extends MovieResponseDto {
  @ApiProperty({
    type: [String],
    description:
      'Avisos sobre la edición. Por ejemplo, si se editó una película de SWAPI sin bloquearla, ' +
      'la próxima sincronización sobrescribirá los cambios.',
    example: [],
  })
  warnings: string[];
}

export class MovieListItemDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'A New Hope' })
  title: string;

  @ApiProperty({ example: 4, nullable: true, type: Number })
  episodeId: number | null;

  @ApiProperty({ example: '1977-05-25' })
  releaseDate: string;

  @ApiProperty({ example: 'George Lucas' })
  director: string;

  @ApiPropertyOptional({
    example: '1',
    nullable: true,
    type: String,
    description:
      'Solo con el permiso `movies:sync-metadata`. Id en SWAPI; `null` si la creó un admin.',
  })
  externalId?: string | null;

  @ApiPropertyOptional({
    description:
      'Solo con el permiso `movies:sync-metadata`. `true` = la sincronización no la modifica.',
  })
  syncLocked?: boolean;
}

export class MovieDetailDto extends OmitType(MovieResponseDto, [
  'externalId',
  'syncLocked',
] as const) {}
