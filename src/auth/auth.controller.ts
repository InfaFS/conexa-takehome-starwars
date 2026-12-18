import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  AuthenticatedOnly,
  Public,
} from '../authorization/access.decorators.js';
import { CurrentUser } from './current-user.decorator.js';
import { ApiErrorResponse } from '../common/swagger/api-error-response.js';
import type { AuthenticatedUser } from '../users/authenticated-user.js';
import { AuthService } from './auth.service.js';
import {
  MeResponseDto,
  SignupResponseDto,
  TokenResponseDto,
} from './dto/auth-responses.dto.js';
import { LoginDto, SignupDto } from './dto/credentials.dto.js';

/** Límite más estricto en sign-up y login, contra fuerza bruta. Se resuelve por request. */
const authThrottle = {
  default: {
    limit: () => Number(process.env.THROTTLE_AUTH_LIMIT ?? 10),
    ttl: () => Number(process.env.THROTTLE_TTL_MS ?? 60_000),
  },
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('signup')
  @Public()
  @Throttle(authThrottle)
  @ApiOperation({
    summary: 'Registrar un usuario',
    description: 'Crea un usuario con el rol por defecto (REGULAR).',
  })
  @ApiCreatedResponse({ type: SignupResponseDto })
  @ApiErrorResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Datos inválidos',
    message: [
      'email debe ser un email válido',
      'password debe tener al menos 8 caracteres',
    ],
    path: '/auth/signup',
  })
  @ApiErrorResponse({
    status: HttpStatus.CONFLICT,
    description: 'El email ya está registrado',
    message: 'El email ya está registrado',
    path: '/auth/signup',
  })
  @ApiErrorResponse({
    status: HttpStatus.TOO_MANY_REQUESTS,
    description:
      'Más de THROTTLE_AUTH_LIMIT intentos por minuto desde la misma IP',
    message: 'ThrottlerException: Too Many Requests',
    path: '/auth/signup',
  })
  signup(@Body() body: SignupDto): Promise<SignupResponseDto> {
    return this.auth.signup(body.email, body.password);
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle(authThrottle)
  @ApiOperation({
    summary: 'Iniciar sesión y obtener un token de acceso (JWT)',
  })
  @ApiOkResponse({ type: TokenResponseDto })
  @ApiErrorResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Datos inválidos',
    message: ['email debe ser un email válido'],
    path: '/auth/login',
  })
  @ApiErrorResponse({
    status: HttpStatus.UNAUTHORIZED,
    description:
      'Email o contraseña incorrectos (mismo mensaje en los dos casos, para no revelar qué emails existen)',
    message: 'Email o contraseña incorrectos',
    path: '/auth/login',
  })
  @ApiErrorResponse({
    status: HttpStatus.TOO_MANY_REQUESTS,
    description:
      'Más de THROTTLE_AUTH_LIMIT intentos por minuto desde la misma IP',
    message: 'ThrottlerException: Too Many Requests',
    path: '/auth/login',
  })
  login(@Body() body: LoginDto): Promise<TokenResponseDto> {
    return this.auth.login(body.email, body.password);
  }

  @Get('me')
  @AuthenticatedOnly()
  @ApiOperation({ summary: 'Usuario autenticado, con su rol y sus permisos' })
  @ApiOkResponse({ type: MeResponseDto })
  me(@CurrentUser() user: AuthenticatedUser): Promise<MeResponseDto> {
    return this.auth.me(user);
  }
}
