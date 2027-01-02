import { Injectable } from '@nestjs/common';
import type { JsonValue } from '@prisma/orm-postgres/contract-types';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AiMessageRole, AiToolStep } from './ai.types.js';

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
  }) {
    return this.chats.create({
      projectId: data.projectId,
      userId: data.userId,
      title: data.title,
      ...(data.modelId !== undefined ? { modelId: data.modelId } : {}),
    });
  }

  async updateChatTitle(chatId: number, title: string) {
    return this.chats.where({ id: chatId }).updateFirst({ title });
  }

  async updateChatModel(chatId: number, modelId: number) {
    return this.chats.where({ id: chatId }).updateFirst({ modelId });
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
}
