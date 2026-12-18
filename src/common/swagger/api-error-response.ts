import { HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ErrorResponseDto } from '../dto/error-response.dto.js';

export interface ApiErrorResponseOptions {
  status: HttpStatus;
  description: string;
  /** El `message` real que devuelve la API en este caso. */
  message: string | string[];
  /** Ruta del ejemplo, por ejemplo `/auth/login`. */
  path: string;
}

/**
 * Documenta una respuesta de error con el formato uniforme del filtro de
 * excepciones y un ejemplo propio de cada caso (status, código y mensaje
 * reales), en vez de un ejemplo genérico compartido.
 */
export const ApiErrorResponse = ({
  status,
  description,
  message,
  path,
}: ApiErrorResponseOptions) =>
  ApiResponse({
    status,
    description,
    type: ErrorResponseDto,
    example: {
      statusCode: status,
      error: HttpStatus[status],
      message,
      path,
      timestamp: '2026-12-17T12:00:00.000Z',
    },
  });
