import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  AuthenticatedOnly,
  Public,
} from '../common/decorators/auth.decorators.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { ErrorResponseDto } from '../common/dto/error-response.dto.js';
import type { AuthenticatedUser } from './authenticated-user.js';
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
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Datos inválidos',
  })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'El email ya está registrado',
  })
  @ApiTooManyRequestsResponse({ type: ErrorResponseDto })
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
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Datos inválidos',
  })
  @ApiUnauthorizedResponse({
    type: ErrorResponseDto,
    description: 'Email o contraseña incorrectos',
  })
  @ApiTooManyRequestsResponse({ type: ErrorResponseDto })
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
