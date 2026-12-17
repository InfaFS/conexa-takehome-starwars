import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { isUniqueViolation } from '../common/database-errors.js';
import { UserEntity } from './user.entity.js';

export interface UserCredentials {
  user: AuthenticatedUser;
  passwordHash: string;
}

export interface CreatedUser extends AuthenticatedUser {
  createdAt: Date;
}

/**
 * Acceso a usuarios. El hash de la contraseña solo sale de acá en
 * `findCredentialsByEmail`, para que no pueda filtrarse en una respuesta.
 */
@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
  ) {}

  /** Inserta y traduce el email duplicado a 409 (buscar antes de insertar tendría una carrera). */
  async create(
    email: string,
    passwordHash: string,
    roleId: string,
  ): Promise<CreatedUser> {
    try {
      const saved = await this.users.save(
        this.users.create({
          email: normalizeEmail(email),
          passwordHash,
          roleId,
        }),
      );
      const user = await this.findById(saved.id);
      return { ...user!, createdAt: saved.createdAt };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('El email ya está registrado');
      }
      throw error;
    }
  }

  async findById(id: string): Promise<AuthenticatedUser | null> {
    const user = await this.users.findOne({
      where: { id },
      relations: { role: true },
    });
    return user ? toAuthenticatedUser(user) : null;
  }

  async findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    const user = await this.users
      .createQueryBuilder('user')
      .innerJoinAndSelect('user.role', 'role')
      .where('LOWER(user.email) = :email', { email: normalizeEmail(email) })
      .getOne();
    return user
      ? { user: toAuthenticatedUser(user), passwordHash: user.passwordHash }
      : null;
  }

  async existsByEmail(email: string): Promise<boolean> {
    return this.users
      .createQueryBuilder('user')
      .where('LOWER(user.email) = :email', { email: normalizeEmail(email) })
      .getExists();
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toAuthenticatedUser(user: UserEntity): AuthenticatedUser {
  return {
    id: user.id,
    email: user.email,
    roleId: user.roleId,
    roleName: user.role.name,
  };
}
