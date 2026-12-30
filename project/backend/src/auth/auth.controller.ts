import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CurrentUser,
  Public,
  RefreshTokenError,
  TokenService,
} from '@nestjs/authentication';
import type { TokenPair } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { PublicUser } from '../users/user.types.js';
import { UsersRepository } from '../users/users.repository.js';
import { CredentialsService } from './credentials.service.js';
import { LoginDto, RefreshTokenDto } from './dto/auth.dto.js';
import { UserPolicy } from './user.policy.js';

export interface LoginResponse extends TokenPair {
  user: PublicUser;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly tokens: TokenService,
    private readonly users: UsersRepository,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: LoginDto): Promise<LoginResponse> {
    const user = await this.credentials.verify(body.email, body.password);

    if (!user) {
      throw new UnauthorizedException({
        message: 'Invalid email or password',
        errorCode: 'invalid_credentials',
      });
    }

    const tokens = await this.tokens.issue(String(user.id), {
      method: 'password',
    });

    return { ...tokens, user };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() body: RefreshTokenDto): Promise<TokenPair> {
    return this.tokens.refresh(body.refreshToken, {
      claims: async (claims, userId) => {
        const id = Number(userId);
        const user =
          Number.isInteger(id) && id > 0
            ? await this.users.findActiveById(id)
            : null;

        if (!user) {
          throw new RefreshTokenError('invalid');
        }

        return claims;
      },
    });
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Body() body: RefreshTokenDto): Promise<void> {
    await this.tokens.revoke(body.refreshToken);
  }

  @Get('me')
  @Can(UserPolicy, 'access')
  me(@CurrentUser() user: PublicUser): PublicUser {
    return user;
  }
}
