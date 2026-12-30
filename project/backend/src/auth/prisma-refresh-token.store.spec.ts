import { AuthenticationStorage } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { PrismaRefreshTokenStore } from './prisma-refresh-token.store.js';

const prisma = new PrismaService();
const storage = new AuthenticationStorage({
  contracts: ['refreshTokens'],
  allowInMemoryStorage: true,
});
const store = new PrismaRefreshTokenStore(prisma, storage);

async function deleteContractRows(): Promise<void> {
  const plan = prisma.client.raw.sql`
    DELETE FROM "RefreshToken" WHERE "userId" LIKE ${'user-%'}
  `
    .affectedCount()
    .build();
  await prisma.client.execute(plan);
}

const cases = authenticationStoreContract(
  () => ({ refreshTokens: store }),
  { contracts: ['refreshTokens'], concurrent: true },
);

describe('PrismaRefreshTokenStore', () => {
  beforeAll(async () => {
    await deleteContractRows();
  });

  afterAll(async () => {
    await deleteContractRows();
    await prisma.onModuleDestroy();
  });

  for (const contractCase of cases) {
    it(contractCase.name, () => contractCase.run());
  }
});
