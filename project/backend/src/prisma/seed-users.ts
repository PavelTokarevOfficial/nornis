import type { PasswordHasher } from '@nestjs/authentication';
import type { UserRole } from '../users/user.types.js';

export type SeedClient = Pick<typeof import('./db.js').db, 'orm'>;

export interface SeedAccount {
  email: string;
  password: string;
  role: UserRole;
}

export interface SeedResult {
  created: string[];
  skipped: string[];
}

export const SEED_ACCOUNTS: readonly SeedAccount[] = [
  { email: 'admin@gmail.com', password: 'admin', role: 'ADMIN' },
  { email: 'user@gmail.com', password: 'user', role: 'USER' },
];

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Creates missing seed accounts and leaves existing rows untouched. Existing
 * rows include soft-deleted accounts: the seeder neither changes their fields
 * nor clears `deletedAt`.
 */
export async function seedUsers(
  client: SeedClient,
  accounts: readonly SeedAccount[],
  passwordHasher: PasswordHasher,
): Promise<SeedResult> {
  const result: SeedResult = { created: [], skipped: [] };

  for (const account of accounts) {
    const email = normalizeEmail(account.email);
    const existing = await client.orm.public.User.where({ email })
      .select('id')
      .first();

    if (existing) {
      result.skipped.push(email);
      continue;
    }

    const passwordHash = await passwordHasher.hash(account.password);
    await client.orm.public.User.create({
      email,
      passwordHash,
      role: account.role,
    });
    result.created.push(email);
  }

  return result;
}
