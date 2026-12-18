import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  HealthCheck,
  HealthCheckService,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../authorization/access.decorators.js';

export interface WelcomeResponse {
  status: 'ok';
  message: string;
  docs: string;
}

@ApiTags('health')
@Controller()
@Public()
@SkipThrottle()
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Bienvenida: la API está en línea' })
  welcome(): WelcomeResponse {
    return {
      status: 'ok',
      message: 'Welcome to a galaxy far, far away...',
      docs: '/docs',
    };
  }

  @Get('health')
  @ApiOperation({
    summary: 'Liveness: el proceso está vivo (no consulta la base)',
  })
  liveness(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  @HealthCheck()
  @ApiOperation({
    summary: 'Readiness: la app puede atender (verifica la base)',
  })
  readiness() {
    return this.health.check([
      () => this.db.pingCheck('database').withTimeout(1500),
    ]);
  }
}
