import 'dotenv/config';
import { PasswordHasher } from '@nestjs/authentication';
import { validateEnv } from '../config/env.js';
import { db } from './db.js';
import { seedUsers } from './seed-users.js';

const env = validateEnv(process.env);
const passwordHasher = new PasswordHasher();

const accounts = [
  {
    email: 'admin@nornis.local',
    password: env.SEED_ADMIN_PASSWORD,
    role: 'ADMIN' as const,
  },
  {
    email: 'user@nornis.local',
    password: env.SEED_USER_PASSWORD,
    role: 'USER' as const,
  },
];

try {
  const result = await seedUsers(db, accounts, passwordHasher);
  for (const email of result.created) {
    console.log(`Seeded user created: ${email}`);
  }
  for (const email of result.skipped) {
    console.log(`Seeded user already exists, skipped: ${email}`);
  }
} finally {
  await db.close();
}
