import { Injectable } from '@nestjs/common';
import { and } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  PublicUser,
  UserCredentials,
  UserRole,
  UserSearchResult,
} from './user.types.js';

function toPublicUser(user: {
  id: number;
  email: string;
  nickname: string;
  role: UserRole;
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    nickname: user.nickname,
    role: user.role,
  };
}

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    const user = await this.prisma.client.orm.public.User.where((u) =>
      and(u.email.eq(email), u.deletedAt.isNull()),
    ).first();

    if (!user) {
      return null;
    }

    return {
      user: toPublicUser(user),
      passwordHash: user.passwordHash,
    };
  }

  async findActiveById(id: number): Promise<PublicUser | null> {
    const user = await this.prisma.client.orm.public.User.where((u) =>
      and(u.id.eq(id), u.deletedAt.isNull()),
    )
      .select('id', 'email', 'nickname', 'role')
      .first();

    return user ? toPublicUser(user) : null;
  }

  async searchByNickname(nickname: string): Promise<UserSearchResult[]> {
    return this.prisma.client.orm.public.User.where((u) =>
      and(u.nickname.ilike(`%${nickname}%`), u.deletedAt.isNull()),
    )
      .select('id', 'nickname')
      .orderBy((u) => u.nickname.asc())
      .limit(10)
      .all();
  }

  async findActiveByNickname(
    nickname: string,
  ): Promise<UserSearchResult | null> {
    const user = await this.prisma.client.orm.public.User.where((u) =>
      and(u.nickname.eq(nickname), u.deletedAt.isNull()),
    )
      .select('id', 'nickname')
      .first();

    return user ?? null;
  }

  async updatePasswordHash(id: number, passwordHash: string): Promise<void> {
    await this.prisma.client.orm.public.User.where({ id }).updateFirst({
      passwordHash,
    });
  }
}
