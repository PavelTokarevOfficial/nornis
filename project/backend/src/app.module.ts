import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { validateEnv } from './config/env.js';
import { HealthModule } from './health/health.module.js';
import { AiModule } from './ai/ai.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CharactersModule } from './characters/characters.module.js';
import { DocumentsModule } from './documents/documents.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProjectsModule } from './projects/projects.module.js';
import { StorageModule } from './storage/storage.module.js';
import { StoriesModule } from './stories/stories.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    AuthenticationModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        accessToken: {
          key: config.getOrThrow<string>('JWT_SECRET'),
          ttl: '15m',
        },
        refreshToken: {
          ttl: '30d',
          absoluteTtl: '30d',
        },
      }),
    }),
    AuthorizationModule.forRoot(),
    HealthModule,
    UsersModule,
    AuthModule,
    ProjectsModule,
    DocumentsModule,
    CharactersModule,
    StoriesModule,
    AiModule,
    StorageModule,
  ],
})
export class AppModule {}
