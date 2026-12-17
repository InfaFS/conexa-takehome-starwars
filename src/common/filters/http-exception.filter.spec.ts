import {
  type ArgumentsHost,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { AllExceptionsFilter } from './http-exception.filter.js';

function hostFor(url = '/movies') {
  const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ url }),
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  return { host, response };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  it('da formato uniforme a las HttpException', () => {
    const { host, response } = hostFor();
    filter.catch(new NotFoundException('Película no encontrada'), host);
    expect(response.status).toHaveBeenCalledWith(404);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 404,
      error: 'NOT_FOUND',
      message: 'Película no encontrada',
      path: '/movies',
      timestamp: expect.any(String),
    });
  });

  it('conserva la lista de errores de validación', () => {
    const { host, response } = hostFor();
    filter.catch(new BadRequestException(['a', 'b']), host);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: ['a', 'b'] }),
    );
  });

  it('traduce una violación de UNIQUE a 409', () => {
    const { host, response } = hostFor();
    const error = new QueryFailedError(
      'INSERT',
      [],
      Object.assign(new Error(), { code: '23505' }),
    );
    filter.catch(error, host);
    expect(response.status).toHaveBeenCalledWith(409);
  });

  it('responde 500 genérico ante errores no controlados, sin filtrar detalles', () => {
    const { host, response } = hostFor();
    filter.catch(new Error('password=secreta en el stack'), host);
    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Error interno del servidor' }),
    );
  });
});
