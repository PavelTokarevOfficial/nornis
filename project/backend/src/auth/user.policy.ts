import { Policy } from '@nestjs/authorization';
import type { PublicUser } from '../users/user.types.js';

@Policy()
export class UserPolicy {
  /**
   * ADMIN and USER currently have identical access. Role-specific rules will
   * be added here when product behavior requires them.
   */
  access(user: PublicUser | null): boolean {
    return user?.role === 'ADMIN' || user?.role === 'USER';
  }
}
