import { ApiProperty } from '@nestjs/swagger';

export class TokenResponseDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  accessToken: string;

  @ApiProperty({ example: 'Bearer' })
  tokenType: 'Bearer';

  @ApiProperty({ example: '1h', description: 'Vigencia del token' })
  expiresIn: string;
}

export class UserResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'luke@rebellion.org' })
  email: string;

  @ApiProperty({ example: 'REGULAR' })
  role: string;
}

export class SignupResponseDto extends UserResponseDto {
  @ApiProperty()
  createdAt: Date;
}

export class MeResponseDto extends UserResponseDto {
  @ApiProperty({ example: ['movies:list', 'movies:read'], type: [String] })
  permissions: string[];
}
