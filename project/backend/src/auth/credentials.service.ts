import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import type { PublicUser } from '../users/user.types.js';
import { UsersRepository } from '../users/users.repository.js';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class CredentialsService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async verify(email: string, password: string): Promise<PublicUser | null> {
    const found = await this.users.findCredentialsByEmail(normalizeEmail(email));
    const valid = await this.passwordHasher.verify(password, found?.passwordHash);

    if (!valid || !found) {
      return null;
    }

    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      const passwordHash = await this.passwordHasher.hash(password);
      await this.users.updatePasswordHash(found.user.id, passwordHash);
    }

    return found.user;
  }
}
