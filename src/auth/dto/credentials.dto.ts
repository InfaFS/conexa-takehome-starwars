import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class SignupDto {
  @ApiProperty({ example: 'luke@rebellion.org' })
  @IsEmail({}, { message: 'email debe ser un email válido' })
  @MaxLength(254)
  email: string;

  @ApiProperty({ example: 'MayTheForce1', minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8, { message: 'password debe tener al menos 8 caracteres' })
  @MaxLength(128)
  password: string;
}

export class LoginDto {
  @ApiProperty({ example: 'luke@rebellion.org' })
  @IsEmail({}, { message: 'email debe ser un email válido' })
  @MaxLength(254)
  email: string;

  /** Sin reglas de largo mínimo: se validan en el sign-up, no en el login. */
  @ApiProperty({ example: 'MayTheForce1' })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;
}
