import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { UserAuthCache } from '../authorization/user-auth.cache.js';
import { IS_PUBLIC_KEY } from '../common/decorators/auth.decorators.js';
import type { AuthenticatedUser } from './authenticated-user.js';
import type { JwtPayload } from './auth.service.js';

/**
 * Guard global de autenticación. Toda ruta exige un JWT válido salvo las
 * marcadas con `@Public()`. Carga el usuario actual (cacheado, ADR 0002): un
 * usuario eliminado deja de poder entrar aunque su token no haya vencido.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly users: UserAuthCache,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const token = extractBearerToken(request.headers.authorization);
    if (!token) {
      throw new UnauthorizedException('Falta el token de acceso');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Token inválido o vencido');
    }
    if (typeof payload.sub !== 'string') {
      throw new UnauthorizedException('Token inválido o vencido');
    }

    let user: AuthenticatedUser | null;
    try {
      user = await this.users.get(payload.sub);
    } catch (error) {
      this.logger.error('No se pudo cargar el usuario autenticado', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw new ServiceUnavailableException(
        'No se pudo verificar la autenticación',
      );
    }
    if (!user) {
      throw new UnauthorizedException('Token inválido o vencido');
    }

    request.user = user;
    return true;
  }
}

export function extractBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}
