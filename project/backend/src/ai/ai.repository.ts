import { Injectable } from '@nestjs/common';
import type { JsonValue } from '@prisma/orm-postgres/contract-types';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AiImageGenerationStatus, AiMessageRole, AiToolStep } from './ai.types.js';

function parseSteps(value: unknown): AiToolStep[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (entry): entry is AiToolStep =>
      typeof entry === 'object' &&
      entry !== null &&
      typeof (entry as Record<string, unknown>).id === 'string' &&
      typeof (entry as Record<string, unknown>).name === 'string' &&
      typeof (entry as Record<string, unknown>).status === 'string',
  );
}

@Injectable()
export class AiRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get chats() {
    return this.prisma.client.orm.public.AiChat;
  }

  private get messages() {
    return this.prisma.client.orm.public.AiMessage;
  }

  private get models() {
    return this.prisma.client.orm.public.AiModel;
  }

  private get imageGenerations() {
    return this.prisma.client.orm.public.AiImageGeneration;
  }

  async listModels() {
    return this.models.orderBy((model) => model.id.asc()).all();
  }

  async findModel(modelId: number) {
    return this.models.where({ id: modelId }).first();
  }

  async findModelByKey(key: string) {
    return this.models.where({ key }).first();
  }

  async listChats(projectId: number, userId: number) {
    return this.chats
      .where({ projectId, userId })
      .orderBy((chat) => chat.updatedAt.desc())
      .all();
  }

  async findChat(projectId: number, userId: number, chatId: number) {
    return this.chats.where({ projectId, userId, id: chatId }).first();
  }

  async createChat(data: {
    projectId: number;
    userId: number;
    title: string;
    modelId?: number | null;
    imageModelId?: number | null;
  }) {
    return this.chats.create({
      projectId: data.projectId,
      userId: data.userId,
      title: data.title,
      ...(data.modelId !== undefined ? { modelId: data.modelId } : {}),
      ...(data.imageModelId !== undefined
        ? { imageModelId: data.imageModelId }
        : {}),
    });
  }

  async updateChatTitle(chatId: number, title: string) {
    return this.chats.where({ id: chatId }).updateFirst({ title });
  }

  async updateChatModels(
    chatId: number,
    data: { modelId?: number; imageModelId?: number },
  ) {
    return this.chats.where({ id: chatId }).updateFirst(data);
  }

  async deleteChat(chatId: number) {
    return this.chats.where({ id: chatId }).deleteFirst();
  }

  async listMessages(chatId: number) {
    const rows = await this.messages
      .where({ chatId })
      .orderBy((message) => message.id.asc())
      .all();
    return rows.map((row) => ({
      ...row,
      steps: parseSteps(row.steps),
    }));
  }

  async createMessage(data: {
    chatId: number;
    role: AiMessageRole;
    content: string;
    reasoning?: string;
    steps?: AiToolStep[];
  }) {
    const row = await this.messages.create({
      chatId: data.chatId,
      role: data.role,
      content: data.content,
      ...(data.reasoning ? { reasoning: data.reasoning } : {}),
      ...(data.steps
        ? { steps: data.steps as unknown as JsonValue }
        : {}),
    });
    return { ...row, steps: parseSteps(row.steps) };
  }

  async findMessage(chatId: number, messageId: number) {
    const row = await this.messages.where({ chatId, id: messageId }).first();
    return row ? { ...row, steps: parseSteps(row.steps) } : null;
  }

  async updateMessageSteps(messageId: number, steps: AiToolStep[]) {
    const row = await this.messages
      .where({ id: messageId })
      .updateFirst({ steps: steps as unknown as JsonValue });
    return row ? { ...row, steps: parseSteps(row.steps) } : null;
  }

  async createImageGeneration(data: {
    chatId: number;
    imageModelId: number | null;
    stepId: string;
    documentId: number;
    prompt: string;
    alt: string;
  }) {
    return this.imageGenerations.create(data);
  }

  async findImageGeneration(chatId: number, generationId: number) {
    return this.imageGenerations
      .where({ chatId, id: generationId })
      .first();
  }

  async linkImageGenerationsToMessage(
    generationIds: number[],
    messageId: number,
  ): Promise<void> {
    for (const id of generationIds) {
      await this.imageGenerations
        .where({ id })
        .updateFirst({ messageId });
    }
  }

  async claimImageGeneration(id: number) {
    return this.imageGenerations
      .where({ id, status: 'PENDING' })
      .updateFirst({ status: 'PROCESSING', errorCode: null });
  }

  async rejectImageGeneration(id: number) {
    return this.imageGenerations
      .where({ id, status: 'PENDING' })
      .updateFirst({ status: 'REJECTED' });
  }

  async updateImageGeneration(
    id: number,
    data: {
      status?: AiImageGenerationStatus;
      imageId?: number | null;
      errorCode?: string | null;
    },
  ) {
    return this.imageGenerations.where({ id }).updateFirst(data);
  }
}
