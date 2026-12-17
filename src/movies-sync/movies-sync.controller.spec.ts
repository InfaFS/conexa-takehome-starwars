import { BadGatewayException, ConflictException } from '@nestjs/common';
import { MoviesSourceError } from './movies-source.js';
import { MoviesSyncController } from './movies-sync.controller.js';
import {
  type MoviesSyncService,
  SyncInProgressError,
} from './movies-sync.service.js';

describe('MoviesSyncController', () => {
  const service = { sync: vi.fn() };
  const controller = new MoviesSyncController(
    service as unknown as MoviesSyncService,
  );

  it('devuelve el resumen de la sincronización', async () => {
    service.sync.mockResolvedValue({ created: 6 });
    await expect(controller.run()).resolves.toEqual({ created: 6 });
    expect(service.sync).toHaveBeenCalledWith('manual');
  });

  it('traduce "sincronización en curso" a 409', async () => {
    service.sync.mockRejectedValue(new SyncInProgressError());
    await expect(controller.run()).rejects.toThrow(ConflictException);
  });

  it('traduce una falla de SWAPI a 502', async () => {
    service.sync.mockRejectedValue(new MoviesSourceError('timeout'));
    await expect(controller.run()).rejects.toThrow(BadGatewayException);
  });

  it('propaga cualquier otro error', async () => {
    service.sync.mockRejectedValue(new Error('otro'));
    await expect(controller.run()).rejects.toThrow('otro');
  });
});
