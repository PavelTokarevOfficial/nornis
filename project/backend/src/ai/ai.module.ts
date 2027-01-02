import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentsModule } from '../documents/documents.module.js';
import { AiController, AiModelsController } from './ai.controller.js';
import {
  AI_PROVIDER,
  type AiProvider,
} from './ai.provider.js';
import { AiRepository } from './ai.repository.js';
import { AiService } from './ai.service.js';
import { ProxyApiProvider } from './proxyapi.provider.js';

@Module({
  imports: [DocumentsModule],
  controllers: [AiController, AiModelsController],
  providers: [
    AiRepository,
    AiService,
    {
      provide: AI_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): AiProvider | null => {
        const apiKey = (config.get<string>('PROXYAPI_API_KEY') ?? '').trim();
        if (!apiKey) {
          return null;
        }
        const baseUrl =
          config.get<string>('PROXYAPI_BASE_URL') ??
          'https://api.proxyapi.ru/v1';
        return new ProxyApiProvider({ baseUrl, apiKey });
      },
    },
  ],
})
export class AiModule {}
