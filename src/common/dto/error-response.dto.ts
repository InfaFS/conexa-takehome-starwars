import { ApiProperty } from '@nestjs/swagger';

/** Formato de todas las respuestas de error (ver AllExceptionsFilter). */
export class ErrorResponseDto {
  @ApiProperty({ description: 'Código HTTP' })
  statusCode: number;

  @ApiProperty({ description: 'Nombre del status, por ejemplo NOT_FOUND' })
  error: string;

  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    description: 'Mensaje, o lista de errores de validación',
  })
  message: string | string[];

  @ApiProperty({ description: 'Ruta del request' })
  path: string;

  @ApiProperty({ description: 'Momento del error (ISO 8601)' })
  timestamp: string;
}
