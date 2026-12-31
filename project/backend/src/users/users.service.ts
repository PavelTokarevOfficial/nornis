import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { StorageService } from '../storage/storage.service.js';
import type { PublicUser } from './user.types.js';
import type { UpdateCurrentUserDto } from './dto/users.dto.js';
import { UsersRepository } from './users.repository.js';

export const MAX_AVATAR_BYTES = 10 * 1024 * 1024;

const AVATAR_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export interface UploadedAvatar {
  mimetype: string;
  size: number;
  buffer: Buffer;
}

interface PreparedAvatar {
  buffer: Buffer;
  mimetype: string;
  key: string;
}

function invalidCurrentPassword(): never {
  throw new BadRequestException({
    message: 'Current password is invalid',
    errorCode: 'invalid_current_password',
  });
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly storage: StorageService,
  ) {}

  async updateCurrentUser(
    user: PublicUser,
    dto: UpdateCurrentUserDto,
  ): Promise<PublicUser> {
    if (
      dto.nickname === undefined &&
      dto.email === undefined &&
      dto.password === undefined
    ) {
      throw new BadRequestException({
        message: 'At least one field must be provided',
        errorCode: 'validation_failed',
      });
    }

    const data: {
      nickname?: string;
      email?: string;
      passwordHash?: string;
    } = {};

    if (dto.nickname !== undefined && dto.nickname !== user.nickname) {
      if (await this.users.nicknameExists(dto.nickname, user.id)) {
        throw new ConflictException({
          message: 'Nickname is already in use',
          errorCode: 'nickname_taken',
        });
      }
      data.nickname = dto.nickname;
    }

    if (dto.email !== undefined && dto.email !== user.email) {
      if (!dto.currentPassword) {
        invalidCurrentPassword();
      }
      const credentials = await this.users.findCredentialsById(user.id);
      if (
        !credentials ||
        !(await this.passwordHasher.verify(
          dto.currentPassword,
          credentials.passwordHash,
        ))
      ) {
        invalidCurrentPassword();
      }
      if (await this.users.emailExists(dto.email, user.id)) {
        throw new ConflictException({
          message: 'Email is already in use',
          errorCode: 'email_taken',
        });
      }
      data.email = dto.email;
    }

    if (dto.password !== undefined) {
      data.passwordHash = await this.passwordHasher.hash(dto.password);
    }

    if (Object.keys(data).length === 0) {
      return user;
    }

    return this.users.updateProfile(user.id, data);
  }

  async updateAvatar(
    user: PublicUser,
    file: UploadedAvatar | undefined,
  ): Promise<PublicUser> {
    if (!file) {
      throw new BadRequestException({
        message: 'Avatar image must be a JPEG, PNG or WebP file',
        errorCode: 'invalid_avatar_type',
      });
    }
    const prepared = this.prepareAvatar(user.id, file);
    const previous = await this.users.findAvatarLocation(user.id);

    await this.storage.uploadObject(
      prepared.key,
      prepared.buffer,
      prepared.mimetype,
    );

    let updated: PublicUser;
    try {
      updated = await this.users.setAvatar(
        user.id,
        prepared.key,
        prepared.mimetype,
      );
    } catch (error) {
      await this.deleteAvatarQuietly(prepared.key);
      throw error;
    }

    if (previous) {
      await this.deleteAvatarQuietly(previous.avatarKey);
    }

    return updated;
  }

  async getUserAvatar(
    userId: number,
  ): Promise<{ buffer: Buffer; mimetype: string }> {
    const location = await this.users.findAvatarLocation(userId);
    if (!location) {
      throw new NotFoundException({
        message: 'Avatar not found',
        errorCode: 'avatar_not_found',
      });
    }

    const buffer = await this.storage.getObject(location.avatarKey);
    if (!buffer) {
      throw new NotFoundException({
        message: 'Avatar not found',
        errorCode: 'avatar_not_found',
      });
    }

    return { buffer, mimetype: location.avatarMime };
  }

  private prepareAvatar(
    userId: number,
    file: UploadedAvatar,
  ): PreparedAvatar {
    const extension = AVATAR_EXTENSIONS[file.mimetype];
    if (!extension || file.size === 0) {
      throw new BadRequestException({
        message: 'Avatar image must be a JPEG, PNG or WebP file',
        errorCode: 'invalid_avatar_type',
      });
    }
    if (file.size > MAX_AVATAR_BYTES) {
      throw new PayloadTooLargeException({
        message: 'Avatar image must not exceed 10 MB',
        errorCode: 'payload_too_large',
      });
    }

    return {
      buffer: file.buffer,
      mimetype: file.mimetype,
      key: `avatars/${userId}/${randomUUID()}.${extension}`,
    };
  }

  private async deleteAvatarQuietly(key: string): Promise<void> {
    try {
      await this.storage.deleteObject(key);
    } catch {
      this.logger.warn(`Failed to remove obsolete avatar object ${key}`);
    }
  }
}
