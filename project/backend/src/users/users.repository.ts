import { Injectable } from '@nestjs/common';
import { and } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  PublicUser,
  UserAvatarLocation,
  UserCredentials,
  UserRole,
  UserSearchResult,
} from './user.types.js';

function toPublicUser(user: {
  id: number;
  email: string;
  nickname: string;
  role: UserRole;
  avatarKey: string | null;
  updatedAt: Date;
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    nickname: user.nickname,
    role: user.role,
    avatarUrl: user.avatarKey
      ? `/users/${user.id}/avatar?v=${user.updatedAt.getTime()}`
      : null,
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

  async findCredentialsById(id: number): Promise<UserCredentials | null> {
    const user = await this.prisma.client.orm.public.User.where((u) =>
      and(u.id.eq(id), u.deletedAt.isNull()),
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
      .select(
        'id',
        'email',
        'nickname',
        'role',
        'avatarKey',
        'updatedAt',
      )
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

  async findActiveByNickname(nickname: string): Promise<PublicUser | null> {
    const user = await this.prisma.client.orm.public.User.where((u) =>
      and(u.nickname.eq(nickname), u.deletedAt.isNull()),
    )
      .select(
        'id',
        'email',
        'nickname',
        'role',
        'avatarKey',
        'updatedAt',
      )
      .first();

    return user ? toPublicUser(user) : null;
  }

  async emailExists(email: string, excludeUserId: number): Promise<boolean> {
    const user = await this.prisma.client.orm.public.User.where((u) =>
      u.email.eq(email),
    )
      .select('id')
      .first();

    return user !== null && user.id !== excludeUserId;
  }

  async nicknameExists(
    nickname: string,
    excludeUserId: number,
  ): Promise<boolean> {
    const user = await this.prisma.client.orm.public.User.where((u) =>
      u.nickname.eq(nickname),
    )
      .select('id')
      .first();

    return user !== null && user.id !== excludeUserId;
  }

  async updateProfile(
    id: number,
    data: { nickname?: string; email?: string; passwordHash?: string },
  ): Promise<PublicUser> {
    await this.prisma.client.orm.public.User.where({ id }).updateFirst(data);
    const updated = await this.findActiveById(id);
    if (!updated) {
      throw new Error(`User ${id} is missing after profile update`);
    }
    return updated;
  }

  async updatePasswordHash(id: number, passwordHash: string): Promise<void> {
    await this.prisma.client.orm.public.User.where({ id }).updateFirst({
      passwordHash,
    });
  }

  async findAvatarLocation(id: number): Promise<UserAvatarLocation | null> {
    const user = await this.prisma.client.orm.public.User.where((u) =>
      and(u.id.eq(id), u.deletedAt.isNull()),
    )
      .select('avatarKey', 'avatarMime')
      .first();

    if (!user?.avatarKey || !user.avatarMime) {
      return null;
    }

    return { avatarKey: user.avatarKey, avatarMime: user.avatarMime };
  }

  async setAvatar(
    id: number,
    avatarKey: string,
    avatarMime: string,
  ): Promise<PublicUser> {
    await this.prisma.client.orm.public.User.where({ id }).updateFirst({
      avatarKey,
      avatarMime,
    });
    const updated = await this.findActiveById(id);
    if (!updated) {
      throw new Error(`User ${id} is missing after avatar update`);
    }
    return updated;
  }
}
