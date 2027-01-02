import 'dotenv/config';
import { PasswordHasher } from '@nestjs/authentication';
import { db } from './db.js';
import { SEED_MODELS, seedModels } from './seed-models.js';
import { SEED_ACCOUNTS, seedUsers } from './seed-users.js';

const passwordHasher = new PasswordHasher();

try {
  const users = await seedUsers(db, SEED_ACCOUNTS, passwordHasher);
  for (const email of users.created) {
    console.log(`Seeded user created: ${email}`);
  }
  for (const email of users.skipped) {
    console.log(`Seeded user already exists, skipped: ${email}`);
  }

  const models = await seedModels(db, SEED_MODELS);
  for (const key of models.created) {
    console.log(`Seeded AI model created: ${key}`);
  }
  for (const key of models.skipped) {
    console.log(`Seeded AI model already exists, skipped: ${key}`);
  }
} finally {
  await db.close();
}
