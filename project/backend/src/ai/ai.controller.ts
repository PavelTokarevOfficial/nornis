import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Response } from 'express';
import { UserPolicy } from '../auth/user.policy.js';
import type { PublicUser } from '../users/user.types.js';
import { AiService } from './ai.service.js';
import {
  CreateAiChatDto,
  SendAiMessageDto,
  UpdateAiChatDto,
} from './dto/ai.dto.js';
import type {
  AiChatDetail,
  AiChatSummary,
  AiImageGenerationActionResponse,
  AiModel,
} from './ai.types.js';

@Controller('projects/:slug/ai/chats')
@Can(UserPolicy, 'access')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get()
  list(
    @Param('slug') slug: string,
    @CurrentUser() user: PublicUser,
  ): Promise<AiChatSummary[]> {
    return this.ai.listChats(slug, user);
  }

  @Post()
  create(
    @Param('slug') slug: string,
    @Body() dto: CreateAiChatDto,
    @CurrentUser() user: PublicUser,
  ): Promise<AiChatSummary> {
    return this.ai.createChat(slug, dto, user);
  }

  @Patch(':chatId')
  update(
    @Param('slug') slug: string,
    @Param('chatId', ParseIntPipe) chatId: number,
    @Body() dto: UpdateAiChatDto,
    @CurrentUser() user: PublicUser,
  ): Promise<AiChatSummary> {
    return this.ai.updateChat(slug, chatId, dto, user);
  }

  @Get(':chatId')
  detail(
    @Param('slug') slug: string,
    @Param('chatId', ParseIntPipe) chatId: number,
    @CurrentUser() user: PublicUser,
  ): Promise<AiChatDetail> {
    return this.ai.getChat(slug, chatId, user);
  }

  @Delete(':chatId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('slug') slug: string,
    @Param('chatId', ParseIntPipe) chatId: number,
    @CurrentUser() user: PublicUser,
  ): Promise<void> {
    await this.ai.deleteChat(slug, chatId, user);
  }

  @Post(':chatId/image-generations/:generationId/approve')
  @HttpCode(HttpStatus.OK)
  approveImage(
    @Param('slug') slug: string,
    @Param('chatId', ParseIntPipe) chatId: number,
    @Param('generationId', ParseIntPipe) generationId: number,
    @CurrentUser() user: PublicUser,
  ): Promise<AiImageGenerationActionResponse> {
    return this.ai.approveImageGeneration(slug, chatId, generationId, user);
  }

  @Post(':chatId/image-generations/:generationId/reject')
  @HttpCode(HttpStatus.OK)
  rejectImage(
    @Param('slug') slug: string,
    @Param('chatId', ParseIntPipe) chatId: number,
    @Param('generationId', ParseIntPipe) generationId: number,
    @CurrentUser() user: PublicUser,
  ): Promise<AiImageGenerationActionResponse> {
    return this.ai.rejectImageGeneration(slug, chatId, generationId, user);
  }

  @Post(':chatId/messages')
  async sendMessage(
    @Param('slug') slug: string,
    @Param('chatId', ParseIntPipe) chatId: number,
    @Body() dto: SendAiMessageDto,
    @CurrentUser() user: PublicUser,
    @Res() response: Response,
  ): Promise<void> {
    const prepared = await this.ai.prepareMessage(slug, chatId, dto, user);

    response.status(HttpStatus.OK);
    response.setHeader(
      'Content-Type',
      'application/x-ndjson; charset=utf-8',
    );
    response.setHeader('Cache-Control', 'no-cache, no-transform');
    response.setHeader('X-Accel-Buffering', 'no');
    response.flushHeaders();

    const controller = new AbortController();
    const onClose = () => {
      if (!response.writableEnded) {
        controller.abort();
      }
    };
    response.on('close', onClose);

    try {
      for await (const event of this.ai.streamMessage(
        prepared,
        controller.signal,
      )) {
        if (response.writableEnded || response.destroyed) {
          controller.abort();
          break;
        }
        response.write(`${JSON.stringify(event)}\n`);
      }
    } finally {
      response.off('close', onClose);
      if (!response.writableEnded) {
        response.end();
      }
    }
  }
}

@Controller('projects/:slug/ai/models')
@Can(UserPolicy, 'access')
export class AiModelsController {
  constructor(private readonly ai: AiService) {}

  @Get()
  list(
    @Param('slug') slug: string,
    @CurrentUser() user: PublicUser,
  ): Promise<AiModel[]> {
    return this.ai.listModels(slug, user);
  }
}
