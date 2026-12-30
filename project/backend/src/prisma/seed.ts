import 'dotenv/config';
import { PasswordHasher } from '@nestjs/authentication';
import { db } from './db.js';
import { SEED_ACCOUNTS, seedUsers } from './seed-users.js';

const passwordHasher = new PasswordHasher();

try {
  const result = await seedUsers(db, SEED_ACCOUNTS, passwordHasher);
  for (const email of result.created) {
    console.log(`Seeded user created: ${email}`);
  }
  for (const email of result.skipped) {
    console.log(`Seeded user already exists, skipped: ${email}`);
  }
} finally {
  await db.close();
}
