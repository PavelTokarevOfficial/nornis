import { Controller, Get, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { UserPolicy } from '../auth/user.policy.js';
import { SearchUsersQueryDto } from './dto/users.dto.js';
import { UsersRepository } from './users.repository.js';

@Controller('users')
@Can(UserPolicy, 'access')
export class UsersController {
  constructor(private readonly users: UsersRepository) {}

  @Get('search')
  async search(@Query() query: SearchUsersQueryDto) {
    const term = query.q?.trim() ?? '';
    if (!term) {
      return [];
    }
    return this.users.searchByNickname(term);
  }
}
