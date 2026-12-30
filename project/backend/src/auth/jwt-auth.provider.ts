import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
} from '@nestjs/authentication';
import type { JwtClaims } from '@nestjs/authentication';
import type { PublicUser } from '../users/user.types.js';
import { UsersRepository } from '../users/users.repository.js';

@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<PublicUser> {
  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this, { order: 1 });
  }

  protected async validate(claims: JwtClaims): Promise<PublicUser | null> {
    const id = Number(claims.sub);

    if (!Number.isInteger(id) || id <= 0) {
      return null;
    }

    return this.users.findActiveById(id);
  }
}
