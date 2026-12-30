import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import './authentication.types.js';
import { AuthController } from './auth.controller.js';
import { CredentialsService } from './credentials.service.js';
import { JwtAuthProvider } from './jwt-auth.provider.js';
import { PrismaRefreshTokenStore } from './prisma-refresh-token.store.js';
import { UserPolicy } from './user.policy.js';

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [
    CredentialsService,
    JwtAuthProvider,
    PrismaRefreshTokenStore,
    UserPolicy,
  ],
})
export class AuthModule {}
