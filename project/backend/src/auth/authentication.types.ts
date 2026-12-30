import type { PublicUser } from '../users/user.types.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: PublicUser;
  }
}

