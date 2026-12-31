import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Put,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { UserPolicy } from '../auth/user.policy.js';
import type { PublicUser } from './user.types.js';
import { SearchUsersQueryDto, UpdateCurrentUserDto } from './dto/users.dto.js';
import {
  MAX_AVATAR_BYTES,
  UsersService,
  type UploadedAvatar,
} from './users.service.js';
import { UsersRepository } from './users.repository.js';

@Controller('users')
@Can(UserPolicy, 'access')
export class UsersController {
  constructor(
    private readonly users: UsersRepository,
    private readonly usersService: UsersService,
  ) {}

  @Get('search')
  async search(@Query() query: SearchUsersQueryDto) {
    const term = query.q?.trim() ?? '';
    if (!term) {
      return [];
    }
    return this.users.searchByNickname(term);
  }

  @Patch('me')
  updateMe(
    @Body() dto: UpdateCurrentUserDto,
    @CurrentUser() user: PublicUser,
  ): Promise<PublicUser> {
    return this.usersService.updateCurrentUser(user, dto);
  }

  @Put('me/avatar')
  @UseInterceptors(
    FileInterceptor('avatar', {
      limits: { fileSize: MAX_AVATAR_BYTES, files: 1 },
    }),
  )
  updateAvatar(
    @UploadedFile() avatar: UploadedAvatar | undefined,
    @CurrentUser() user: PublicUser,
  ): Promise<PublicUser> {
    return this.usersService.updateAvatar(user, avatar);
  }

  @Get(':id/avatar')
  async avatar(
    @Param('id', ParseIntPipe) id: number,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const avatar = await this.usersService.getUserAvatar(id);
    res.set({
      'Content-Type': avatar.mimetype,
      'Content-Length': String(avatar.buffer.length),
      'Cache-Control': 'private, max-age=60',
    });
    return new StreamableFile(avatar.buffer);
  }
}
