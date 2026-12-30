import { Injectable } from '@nestjs/common';
import type {
  RefreshTokenRecord,
  RefreshTokenStore,
} from '@nestjs/authentication';
import { AuthenticationStorage } from '@nestjs/authentication';
import { and } from '@prisma/orm-postgres/orm-client';
import type { JsonValue } from '@prisma/orm-postgres/contract-types';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class PrismaRefreshTokenStore implements RefreshTokenStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const row = await this.prisma.client.orm.public.RefreshToken.first({ id });

    if (!row) {
      return undefined;
    }

    return {
      id: row.id,
      familyId: row.familyId,
      userId: row.userId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      familyExpiresAt: row.familyExpiresAt,
      ...(row.usedAt !== null ? { usedAt: row.usedAt } : {}),
      ...(row.claims !== null
        ? { claims: row.claims as Record<string, unknown> }
        : {}),
    };
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    const client = this.prisma.client;

    await client.orm.public.RefreshToken.where((token) =>
      token.familyExpiresAt.lte(record.createdAt),
    ).deleteAll();

    await client.orm.public.RefreshToken.create({
      id: record.id,
      familyId: record.familyId,
      userId: record.userId,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      familyExpiresAt: record.familyExpiresAt,
      ...(record.usedAt !== undefined ? { usedAt: record.usedAt } : {}),
      ...(record.claims !== undefined
        ? { claims: record.claims as JsonValue }
        : {}),
      revoked: false,
    });
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const count = await this.prisma.client.orm.public.RefreshToken.where((token) =>
      and(token.id.eq(id), token.usedAt.isNull()),
    ).updateAndCount({ usedAt: at });

    return count === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.prisma.client.orm.public.RefreshToken.where({ familyId }).updateAll({
      revoked: true,
    });
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const revoked = await this.prisma.client.orm.public.RefreshToken.where({
      familyId,
      revoked: true,
    })
      .select('id')
      .first();

    return revoked !== null;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    await this.prisma.client.orm.public.RefreshToken.where({ userId }).updateAll({
      revoked: true,
    });
  }
}
