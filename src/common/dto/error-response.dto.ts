import { ApiProperty } from '@nestjs/swagger';

export class ErrorResponseDto {
  @ApiProperty({ example: 404 })
  statusCode: number;

  @ApiProperty({ example: 'NOT_FOUND' })
  error: string;

  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: 'Película no encontrada',
  })
  message: string | string[];

  @ApiProperty({ example: '/movies/0b8f...' })
  path: string;

  @ApiProperty({ example: '2026-12-17T12:00:00.000Z' })
  timestamp: string;
}
