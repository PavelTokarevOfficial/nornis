import { randomUUID } from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { DATE_ONLY_PATTERN } from '../documents/document-hierarchy.js';
import type {
  DocumentDetail,
  DocumentSummary,
  DocumentType,
} from '../documents/document.types.js';
import type {
  CreateDocumentDto,
  UpdateDocumentDto,
} from '../documents/dto/documents.dto.js';
import { DocumentsService } from '../documents/documents.service.js';
import type { PublicUser } from '../users/user.types.js';
import type {
  CreateAiChatDto,
  SendAiMessageDto,
  UpdateAiChatDto,
} from './dto/ai.dto.js';
import {
  AI_PROVIDER,
  AiProviderError,
  type AiChatMessage,
  type AiProvider,
  type AiToolCall,
  type AiToolDefinition,
} from './ai.provider.js';
import { buildSystemPrompt } from './ai.prompts.js';
import { AiRepository } from './ai.repository.js';
import {
  DEFAULT_AI_IMAGE_MODEL,
  DEFAULT_AI_MODEL,
  type AiChatDetail,
  type AiChatSummary,
  type AiImageGeneration,
  type AiImageGenerationActionResponse,
  type AiMessage,
  type AiModel,
  type AiModelType,
  type AiStreamEvent,
  type AiToolStep,
  type AiToolStepError,
  type AiToolStepInput,
} from './ai.types.js';

const MAX_TOOL_ROUNDS = 40;

const AI_DOCUMENT_TYPES = [
  'NOTE',
  'CHARACTER',
  'LOCATION',
  'PLANET',
  'RACE',
  'FACTION',
  'ITEM',
  'EVENT',
  'STORY',
  'TIMELINE',
] as const;

const dateSchema = z
  .string()
  .regex(DATE_ONLY_PATTERN, 'Expected a YYYY-MM-DD date');

const documentIdSchema = z.coerce
  .number()
  .int()
  .refine((value) => value !== 0, 'Expected a document id');

const documentParentIdSchema = z.coerce.number().int().positive();

const documentSectionKeySchema = z.enum([
  'PROJECT_DESCRIPTION',
  'ENVIRONMENT',
  'PLOT',
]);

const contentSchema = z.string().max(1_000_000);

const listDocumentsArgsSchema = z.object({}).strict();

const getDocumentArgsSchema = z
  .object({ documentId: documentIdSchema })
  .strict();

const createDocumentArgsSchema = z
  .object({
    parentId: documentParentIdSchema.optional(),
    sectionKey: documentSectionKeySchema.optional(),
    title: z.string().trim().min(1).max(200),
    type: z.enum(AI_DOCUMENT_TYPES).optional(),
    content: contentSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if ((value.parentId === undefined) === (value.sectionKey === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: ['parentId'],
        message: 'Provide either parentId or sectionKey, not both',
      });
    }
  });

const updateDocumentArgsSchema = z
  .object({
    documentId: documentIdSchema,
    title: z.string().trim().min(1).max(200).optional(),
    content: contentSchema.optional(),
    type: z.enum(AI_DOCUMENT_TYPES).optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
  })
  .strict();

const deleteDocumentArgsSchema = z
  .object({ documentId: documentIdSchema })
  .strict();

const generateImageArgsSchema = z
  .object({
    documentId: documentIdSchema,
    prompt: z.string().trim().min(1).max(4000),
    alt: z.string().trim().min(1).max(300).optional(),
  })
  .strict();

export const AI_TOOL_DEFINITIONS: AiToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'list_documents',
      description:
        'List all documents in the current project with their ids, parents, types, titles and dates.',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_document',
      description:
        'Read a single project document or built-in section with its full Markdown content, metadata, dates and parent id.',
      parameters: {
        type: 'object',
        properties: {
          documentId: {
            type: 'integer',
            description:
              'The document id, or a built-in section id (PROJECT_DESCRIPTION=-1, ENVIRONMENT=-2, PLOT=-3).',
          },
        },
        required: ['documentId'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_document',
      description:
        'Create a document inside an existing parent document or built-in section. Provide either a positive parentId or a sectionKey. Any non-SECTION type is allowed under any parent. SECTION is reserved and cannot be created. STORY and EVENT require both startDate and endDate in YYYY-MM-DD format. Optionally provide initial Markdown content.',
      parameters: {
        type: 'object',
        properties: {
          parentId: {
            type: 'integer',
            minimum: 1,
            description:
              'The id of an existing parent document. For a top-level document in a built-in section use sectionKey instead.',
          },
          sectionKey: {
            type: 'string',
            enum: ['PROJECT_DESCRIPTION', 'ENVIRONMENT', 'PLOT'],
            description:
              'Built-in top-level section for the new document. Provide either sectionKey or parentId, not both.',
          },
          title: {
            type: 'string',
            description: 'Document title, at most 200 characters.',
          },
          type: {
            type: 'string',
            enum: [...AI_DOCUMENT_TYPES],
            description: 'Document type. Defaults to NOTE.',
          },
          content: {
            type: 'string',
            description: 'Optional initial Markdown content.',
          },
          startDate: {
            type: 'string',
            description:
              'Mandatory YYYY-MM-DD start date for STORY and EVENT only.',
          },
          endDate: {
            type: 'string',
            description:
              'Mandatory YYYY-MM-DD end date for STORY and EVENT only; must be greater than or equal to startDate.',
          },
        },
        required: ['title'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_document',
      description:
        'Update a document title, Markdown content, type or dates. Built-in sections can only receive content updates. Any non-SECTION type is allowed. Changing to STORY or EVENT requires valid startDate and endDate.',
      parameters: {
        type: 'object',
        properties: {
          documentId: {
            type: 'integer',
            description:
              'The document id, or a built-in section id (PROJECT_DESCRIPTION=-1, ENVIRONMENT=-2, PLOT=-3) for content-only updates.',
          },
          title: {
            type: 'string',
            description: 'New title, at most 200 characters.',
          },
          content: {
            type: 'string',
            description: 'New full Markdown content of the document.',
          },
          type: {
            type: 'string',
            enum: [...AI_DOCUMENT_TYPES],
            description: 'New document type.',
          },
          startDate: {
            type: 'string',
            description:
              'YYYY-MM-DD start date for STORY and EVENT documents.',
          },
          endDate: {
            type: 'string',
            description:
              'YYYY-MM-DD end date for STORY and EVENT documents.',
          },
        },
        required: ['documentId'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_document',
      description:
        'Delete a non-system document together with its descendant documents and images. Built-in sections cannot be deleted. Executed immediately and irreversible; use only on explicit user request.',
      parameters: {
        type: 'object',
        properties: {
          documentId: {
            type: 'integer',
            description: 'The document id.',
          },
        },
        required: ['documentId'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'generate_image',
      description:
        'Queue an image generation request for a project document. Use ONLY when the user explicitly asks to create, draw, illustrate or generate an image. This does not generate immediately: it creates a pending request that the user must approve in the chat before any paid generation or document change. The generated image is inserted at the beginning of the target document after approval.',
      parameters: {
        type: 'object',
        properties: {
          documentId: {
            type: 'integer',
            description:
              'The id of the project document where the approved image will be inserted.',
          },
          prompt: {
            type: 'string',
            description:
              'Detailed visual prompt for the image model, based on the document content.',
          },
          alt: {
            type: 'string',
            description:
              'Short alternative text describing the image, at most 300 characters.',
          },
        },
        required: ['documentId', 'prompt'],
        additionalProperties: false,
      },
    },
  },
];

interface PreparedMessage {
  slug: string;
  user: PublicUser;
  chat: AiChatSummary;
  chatTitleChanged: boolean;
  userMessage: AiMessage;
  providerMessages: AiChatMessage[];
  model: string;
}

interface ToolExecutionResult {
  step: AiToolStep;
  modelResult: string;
}

interface StoredChatRow {
  id: number;
  projectId: number;
  modelId: number | null;
  imageModelId: number | null;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredMessageRow {
  id: number;
  chatId: number;
  role: 'USER' | 'ASSISTANT';
  content: string;
  reasoning: string;
  createdAt: Date;
  steps: AiToolStep[];
}

function chatNotFound(): never {
  throw new NotFoundException({
    message: 'AI chat not found',
    errorCode: 'ai_chat_not_found',
  });
}

function providerNotConfigured(): never {
  throw new ServiceUnavailableException({
    message: 'AI provider is not configured',
    errorCode: 'ai_not_configured',
  });
}

function modelNotFound(): never {
  throw new NotFoundException({
    message: 'AI model not found',
    errorCode: 'ai_model_not_found',
  });
}

function modelNotConfigured(): never {
  throw new ServiceUnavailableException({
    message: 'AI model is not configured',
    errorCode: 'ai_model_not_configured',
  });
}

function imageModelNotConfigured(): never {
  throw new ServiceUnavailableException({
    message: 'AI image model is not configured',
    errorCode: 'ai_image_model_not_configured',
  });
}

function modelTypeMismatch(expected: AiModelType): never {
  throw new BadRequestException({
    message: `AI model must be a ${expected.toLowerCase()} model`,
    errorCode: 'ai_model_type_mismatch',
  });
}

function imageGenerationNotFound(): never {
  throw new NotFoundException({
    message: 'AI image generation not found',
    errorCode: 'ai_image_generation_not_found',
  });
}

function imageGenerationNotPending(): never {
  throw new ConflictException({
    message: 'AI image generation is no longer pending',
    errorCode: 'ai_image_generation_not_pending',
  });
}

function normalizeImageAlt(alt: string | undefined, fallbackTitle: string): string {
  const normalized = (alt ?? fallbackTitle)
    .replace(/[\\[\]\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
  return normalized || 'AI image';
}

function deriveTitle(content: string): string {
  const normalized = content.replace(/\s+/g, ' ').trim();
  if (normalized.length <= 120) {
    return normalized;
  }
  return `${normalized.slice(0, 119)}…`;
}

function formatStepActivity(step: AiToolStep): string {
  const details =
    step.status === 'error'
      ? `error ${step.error?.code ?? 'unknown'}: ${step.error?.message ?? ''}`
      : step.status === 'pending'
        ? `pending approval ${step.result ? JSON.stringify(step.result) : ''}`
        : `ok ${step.result ? JSON.stringify(step.result) : ''}`;
  return `${step.name}(${JSON.stringify(step.input)}) -> ${details}`;
}

function summarizeInput(
  name: string,
  value: unknown,
): AiToolStepInput {
  if (typeof value !== 'object' || value === null) {
    return {};
  }
  const record = value as Record<string, unknown>;
  const input: AiToolStepInput = {};
  if (typeof record.documentId === 'number') {
    input.documentId = record.documentId;
  }
  if (
    (name === 'create_document' || name === 'update_document') &&
    typeof record.parentId === 'number'
  ) {
    input.parentId = record.parentId;
  }
  if (name === 'create_document' && typeof record.sectionKey === 'string') {
    input.sectionKey = record.sectionKey.slice(0, 32);
  }
  if (typeof record.title === 'string') {
    input.title = record.title.slice(0, 200);
  }
  if (typeof record.type === 'string') {
    input.type = record.type.slice(0, 32);
  }
  if (typeof record.startDate === 'string') {
    input.startDate = record.startDate.slice(0, 10);
  }
  if (typeof record.endDate === 'string') {
    input.endDate = record.endDate.slice(0, 10);
  }
  if (name === 'generate_image' && typeof record.prompt === 'string') {
    input.prompt = record.prompt.slice(0, 4000);
  }
  if (name === 'generate_image' && typeof record.alt === 'string') {
    input.alt = record.alt.slice(0, 300);
  }
  return input;
}

function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'arguments';
      return `${path}: ${issue.message}`;
    })
    .join('; ');
}

function serializeDocumentSummary(document: DocumentSummary) {
  return {
    id: document.id,
    parentId: document.parentId,
    position: document.position,
    type: document.type,
    systemKey: document.systemKey,
    sectionKey: document.sectionKey,
    title: document.title,
    startDate: document.startDate,
    endDate: document.endDate,
  };
}

function serializeDocumentResult(
  document: DocumentDetail,
  contentLength: number,
) {
  return {
    id: document.id,
    parentId: document.parentId,
    position: document.position,
    type: document.type,
    systemKey: document.systemKey,
    sectionKey: document.sectionKey,
    title: document.title,
    startDate: document.startDate,
    endDate: document.endDate,
    contentLength,
  };
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly repository: AiRepository,
    private readonly documents: DocumentsService,
    private readonly config: ConfigService,
    @Inject(AI_PROVIDER) private readonly provider: AiProvider | null,
  ) {}

  async listModels(slug: string, user: PublicUser): Promise<AiModel[]> {
    await this.documents.getEditableProjectContext(slug, user);
    const models = await this.repository.listModels();
    const defaultTextKey = this.defaultModelKey();
    const defaultImageKey = this.defaultImageModelKey();
    return models.map((model) => ({
      id: model.id,
      name: model.name,
      key: model.key,
      type: model.type,
      description: model.description,
      isDefault:
        model.type === 'IMAGE'
          ? model.key === defaultImageKey
          : model.key === defaultTextKey,
    }));
  }

  async listChats(
    slug: string,
    user: PublicUser,
  ): Promise<AiChatSummary[]> {
    const project = await this.documents.getEditableProjectContext(slug, user);
    const chats = await this.repository.listChats(project.id, user.id);
    return chats.map((chat) => this.toChatSummary(chat));
  }

  async createChat(
    slug: string,
    dto: CreateAiChatDto,
    user: PublicUser,
  ): Promise<AiChatSummary> {
    const project = await this.documents.getEditableProjectContext(slug, user);
    let modelId: number | null = null;
    if (dto.modelId !== undefined) {
      const model = await this.repository.findModel(dto.modelId);
      if (!model) {
        modelNotFound();
      }
      if (model.type !== 'TEXT') {
        modelTypeMismatch('TEXT');
      }
      modelId = model.id;
    } else {
      const defaultModel = await this.repository.findModelByKey(
        this.defaultModelKey(),
      );
      modelId =
        defaultModel && defaultModel.type === 'TEXT' ? defaultModel.id : null;
    }

    let imageModelId: number | null = null;
    if (dto.imageModelId !== undefined) {
      const imageModel = await this.repository.findModel(dto.imageModelId);
      if (!imageModel) {
        modelNotFound();
      }
      if (imageModel.type !== 'IMAGE') {
        modelTypeMismatch('IMAGE');
      }
      imageModelId = imageModel.id;
    } else {
      const defaultImageModel = await this.repository.findModelByKey(
        this.defaultImageModelKey(),
      );
      imageModelId =
        defaultImageModel && defaultImageModel.type === 'IMAGE'
          ? defaultImageModel.id
          : null;
    }

    const chat = await this.repository.createChat({
      projectId: project.id,
      userId: user.id,
      title: dto.title?.trim() ?? '',
      modelId,
      imageModelId,
    });
    return this.toChatSummary(chat);
  }

  async updateChat(
    slug: string,
    chatId: number,
    dto: UpdateAiChatDto,
    user: PublicUser,
  ): Promise<AiChatSummary> {
    const project = await this.documents.getEditableProjectContext(slug, user);
    const chat = await this.repository.findChat(project.id, user.id, chatId);
    if (!chat) {
      chatNotFound();
    }

    const changes: { modelId?: number; imageModelId?: number } = {};
    if (dto.modelId !== undefined) {
      const model = await this.repository.findModel(dto.modelId);
      if (!model) {
        modelNotFound();
      }
      if (model.type !== 'TEXT') {
        modelTypeMismatch('TEXT');
      }
      changes.modelId = model.id;
    }
    if (dto.imageModelId !== undefined) {
      const imageModel = await this.repository.findModel(dto.imageModelId);
      if (!imageModel) {
        modelNotFound();
      }
      if (imageModel.type !== 'IMAGE') {
        modelTypeMismatch('IMAGE');
      }
      changes.imageModelId = imageModel.id;
    }
    if (changes.modelId === undefined && changes.imageModelId === undefined) {
      throw new BadRequestException({
        message: 'At least one of modelId or imageModelId is required',
        errorCode: 'validation_failed',
      });
    }

    const updated = await this.repository.updateChatModels(chat.id, changes);
    return this.toChatSummary({
      ...chat,
      ...changes,
      updatedAt: updated?.updatedAt ?? chat.updatedAt,
    });
  }

  async approveImageGeneration(
    slug: string,
    chatId: number,
    generationId: number,
    user: PublicUser,
  ): Promise<AiImageGenerationActionResponse> {
    const project = await this.documents.getEditableProjectContext(slug, user);
    const chat = await this.repository.findChat(project.id, user.id, chatId);
    if (!chat) {
      chatNotFound();
    }
    const generation = await this.repository.findImageGeneration(
      chat.id,
      generationId,
    );
    if (!generation) {
      imageGenerationNotFound();
    }
    if (generation.status !== 'PENDING') {
      imageGenerationNotPending();
    }
    if (!this.provider) {
      providerNotConfigured();
    }
    const imageModel = await this.resolveGenerationImageModel(
      generation.imageModelId,
    );

    const claimed = await this.repository.claimImageGeneration(generation.id);
    if (!claimed) {
      imageGenerationNotPending();
    }

    try {
      const generated = await this.provider.generateImage({
        model: imageModel.key,
        prompt: claimed.prompt,
      });
      const saved = await this.documents.attachGeneratedImage(
        slug,
        claimed.documentId,
        generated,
        claimed.alt,
        user,
      );
      const approved =
        (await this.repository.updateImageGeneration(claimed.id, {
          status: 'APPROVED',
          imageId: saved.id,
          errorCode: null,
        })) ?? claimed;
      const finalRow = {
        ...approved,
        status: 'APPROVED' as const,
        imageId: saved.id,
        errorCode: null,
      };
      const message = await this.updateGenerationStep(
        chat.id,
        finalRow,
        {
          status: 'done',
          result: {
            generationId: finalRow.id,
            documentId: finalRow.documentId,
            imageId: saved.id,
            url: saved.url,
            modelName: imageModel.name,
          },
        },
      );
      return {
        generation: this.toImageGeneration(finalRow),
        message,
      };
    } catch (error) {
      const failure = this.describeImageGenerationFailure(error);
      const failed =
        (await this.repository.updateImageGeneration(claimed.id, {
          status: 'FAILED',
          errorCode: failure.code,
        })) ?? claimed;
      const finalRow = {
        ...failed,
        status: 'FAILED' as const,
        errorCode: failure.code,
      };
      await this.updateGenerationStep(chat.id, finalRow, {
        status: 'error',
        error: { code: failure.code, message: failure.message },
      });
      throw failure.exception;
    }
  }

  async rejectImageGeneration(
    slug: string,
    chatId: number,
    generationId: number,
    user: PublicUser,
  ): Promise<AiImageGenerationActionResponse> {
    const project = await this.documents.getEditableProjectContext(slug, user);
    const chat = await this.repository.findChat(project.id, user.id, chatId);
    if (!chat) {
      chatNotFound();
    }
    const generation = await this.repository.findImageGeneration(
      chat.id,
      generationId,
    );
    if (!generation) {
      imageGenerationNotFound();
    }
    if (generation.status !== 'PENDING') {
      imageGenerationNotPending();
    }

    const rejected = await this.repository.rejectImageGeneration(generation.id);
    if (!rejected) {
      imageGenerationNotPending();
    }
    const finalRow = { ...rejected, status: 'REJECTED' as const };
    const message = await this.updateGenerationStep(chat.id, finalRow, {
      status: 'error',
      error: {
        code: 'image_generation_rejected',
        message: 'The user denied image generation',
      },
    });
    return {
      generation: this.toImageGeneration(finalRow),
      message,
    };
  }

  async getChat(
    slug: string,
    chatId: number,
    user: PublicUser,
  ): Promise<AiChatDetail> {
    const project = await this.documents.getEditableProjectContext(slug, user);
    const chat = await this.repository.findChat(project.id, user.id, chatId);
    if (!chat) {
      chatNotFound();
    }
    const messages = await this.repository.listMessages(chat.id);
    return {
      ...this.toChatSummary(chat),
      messages: messages.map((message) => this.toMessage(message)),
    };
  }

  async deleteChat(
    slug: string,
    chatId: number,
    user: PublicUser,
  ): Promise<void> {
    const project = await this.documents.getEditableProjectContext(slug, user);
    const chat = await this.repository.findChat(project.id, user.id, chatId);
    if (!chat) {
      chatNotFound();
    }
    await this.repository.deleteChat(chat.id);
  }

  async prepareMessage(
    slug: string,
    chatId: number,
    dto: SendAiMessageDto,
    user: PublicUser,
  ): Promise<PreparedMessage> {
    const project = await this.documents.getEditableProjectContext(slug, user);
    const chat = await this.repository.findChat(project.id, user.id, chatId);
    if (!chat) {
      chatNotFound();
    }
    if (!this.provider) {
      providerNotConfigured();
    }

    const content = dto.content.trim();
    if (content.length === 0) {
      throw new BadRequestException({
        message: 'Message content must not be empty',
        errorCode: 'validation_failed',
      });
    }

    const model = await this.resolveChatModel(chat.modelId);
    const history = await this.repository.listMessages(chat.id);
    const documents = await this.documents.listDocuments(slug, user);
    const currentDocument =
      dto.currentDocumentId != null
        ? await this.findCurrentDocument(
            slug,
            dto.currentDocumentId,
            user,
          )
        : null;

    const title = chat.title.trim() || deriveTitle(content);
    const updatedChat = await this.repository.updateChatTitle(chat.id, title);
    const chatSummary = this.toChatSummary({
      ...chat,
      title,
      updatedAt: updatedChat?.updatedAt ?? chat.updatedAt,
    });

    const userMessageRow = await this.repository.createMessage({
      chatId: chat.id,
      role: 'USER',
      content,
    });

    const providerMessages: AiChatMessage[] = [
      {
        role: 'system',
        content: buildSystemPrompt({
          project: {
            title: project.title,
            description: project.description,
          },
          documents,
          currentDocument,
        }),
      },
      ...this.toProviderHistory(history),
      { role: 'user', content },
    ];

    return {
      slug,
      user,
      chat: chatSummary,
      chatTitleChanged: title !== chat.title,
      userMessage: this.toMessage(userMessageRow),
      providerMessages,
      model: model.key,
    };
  }

  async *streamMessage(
    prepared: PreparedMessage,
    signal: AbortSignal,
  ): AsyncGenerator<AiStreamEvent> {
    const provider = this.provider;
    if (!provider) {
      providerNotConfigured();
    }

    if (prepared.chatTitleChanged) {
      yield { type: 'chat_updated', chat: prepared.chat };
    }
    yield { type: 'user_message', message: prepared.userMessage };

    const messages = [...prepared.providerMessages];
    const steps: AiToolStep[] = [];
    let assistantText = '';
    let assistantReasoning = '';
    let finished = false;
    let failure: { code: string; message: string } | null = null;

    try {
      for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
        if (signal.aborted) {
          return;
        }
        let roundContent = '';
        let roundReasoning = '';
        const pendingCalls = new Map<
          number,
          { id?: string; name: string; arguments: string }
        >();

        for await (const chunk of provider.streamChatCompletion({
          model: prepared.model,
          messages,
          tools: AI_TOOL_DEFINITIONS,
          signal,
        })) {
          if (signal.aborted) {
            return;
          }
          if (chunk.type === 'reasoning_delta') {
            if (roundReasoning.length === 0 && assistantReasoning.length > 0) {
              assistantReasoning += '\n\n';
              yield { type: 'reasoning_delta', delta: '\n\n' };
            }
            roundReasoning += chunk.delta;
            assistantReasoning += chunk.delta;
            yield { type: 'reasoning_delta', delta: chunk.delta };
          } else if (chunk.type === 'content_delta') {
            roundContent += chunk.delta;
            assistantText += chunk.delta;
            yield { type: 'assistant_delta', delta: chunk.delta };
          } else if (chunk.type === 'tool_call_delta') {
            const existing = pendingCalls.get(chunk.index) ?? {
              name: '',
              arguments: '',
            };
            if (chunk.id) {
              existing.id = chunk.id;
            }
            if (chunk.name) {
              existing.name += chunk.name;
            }
            if (chunk.argumentsDelta) {
              existing.arguments += chunk.argumentsDelta;
            }
            pendingCalls.set(chunk.index, existing);
          }
        }

        if (pendingCalls.size === 0) {
          finished = true;
          break;
        }

        const toolCalls = [...pendingCalls.entries()]
          .sort(([left], [right]) => left - right)
          .map(([index, call]) => ({
            index,
            id: call.id ?? `call_${randomUUID()}`,
            name: call.name.trim(),
            arguments: call.arguments,
          }));

        const assistantToolCalls: AiToolCall[] = toolCalls.map((call) => ({
          id: call.id,
          type: 'function',
          function: { name: call.name, arguments: call.arguments },
        }));
        messages.push({
          role: 'assistant',
          content: roundContent.length > 0 ? roundContent : null,
          tool_calls: assistantToolCalls,
        });

        for (const call of toolCalls) {
          const parsed = this.tryParseArguments(call.arguments);
          const runningStep: AiToolStep = {
            id: call.id,
            name: call.name,
            status: 'running',
            input:
              parsed.ok && typeof parsed.value === 'object'
                ? summarizeInput(call.name, parsed.value)
                : {},
          };
          yield { type: 'tool_start', step: runningStep };
          const execution = await this.executeTool(
            call.id,
            call.name,
            call.arguments,
            prepared,
          );
          steps.push(execution.step);
          yield { type: 'tool_end', step: execution.step };
          messages.push({
            role: 'tool',
            tool_call_id: call.id,
            name: call.name,
            content: execution.modelResult,
          });
        }
      }

      if (!finished) {
        failure = {
          code: 'ai_tool_limit',
          message:
            'The assistant reached the maximum number of tool steps without finishing',
        };
      }
    } catch (error) {
      if (signal.aborted) {
        await this.saveAssistantMessage(
          prepared.chat.id,
          assistantText,
          steps,
          assistantReasoning,
        );
        return;
      }
      failure = this.describeStreamFailure(error);
      this.logger.error(
        `AI stream failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    const savedMessage = await this.saveAssistantMessage(
      prepared.chat.id,
      assistantText,
      steps,
      assistantReasoning,
    );
    if (savedMessage) {
      yield { type: 'assistant_message', message: savedMessage };
    } else if (!failure) {
      failure = {
        code: 'ai_empty_response',
        message: 'The assistant returned an empty response',
      };
    }
    if (failure) {
      yield { type: 'error', error: failure };
    }
  }

  private async saveAssistantMessage(
    chatId: number,
    text: string,
    steps: AiToolStep[],
    reasoning = '',
  ): Promise<AiMessage | null> {
    const content = text.trim();
    if (content.length === 0 && steps.length === 0) {
      return null;
    }
    try {
      const row = await this.repository.createMessage({
        chatId,
        role: 'ASSISTANT',
        content,
        reasoning: reasoning.trim(),
        steps,
      });
      const generationIds = steps
        .map((step) => step.result?.generationId)
        .filter((id): id is number => typeof id === 'number');
      if (generationIds.length > 0) {
        await this.repository.linkImageGenerationsToMessage(
          generationIds,
          row.id,
        );
      }
      return this.toMessage(row);
    } catch (error) {
      this.logger.error(
        `Failed to save assistant message: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  private describeStreamFailure(error: unknown): {
    code: string;
    message: string;
  } {
    if (error instanceof AiProviderError) {
      if (error.code === 'ai_provider_unavailable') {
        return {
          code: 'ai_provider_unavailable',
          message: 'Could not reach the AI provider',
        };
      }
      return {
        code: 'ai_provider_error',
        message: 'The AI provider returned an error',
      };
    }
    return {
      code: 'ai_provider_error',
      message: 'The AI request failed',
    };
  }

  private async findCurrentDocument(
    slug: string,
    documentId: number,
    user: PublicUser,
  ): Promise<DocumentDetail | null> {
    try {
      return await this.documents.getDocument(slug, documentId, user);
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === 404) {
        return null;
      }
      throw error;
    }
  }

  private toProviderHistory(
    history: StoredMessageRow[],
  ): AiChatMessage[] {
    const messages: AiChatMessage[] = [];
    for (const message of history) {
      if (message.role === 'USER') {
        if (message.content.trim().length > 0) {
          messages.push({ role: 'user', content: message.content });
        }
        continue;
      }
      const activity =
        message.steps.length > 0
          ? `\n\n[Tool activity]\n${message.steps.map(formatStepActivity).join('\n')}`
          : '';
      const content = `${message.content}${activity}`.trim();
      if (content.length > 0) {
        messages.push({ role: 'assistant', content });
      }
    }
    return messages;
  }

  private defaultModelKey(): string {
    return this.config.get<string>('AI_MODEL')?.trim() || DEFAULT_AI_MODEL;
  }

  private defaultImageModelKey(): string {
    return (
      this.config.get<string>('AI_IMAGE_MODEL')?.trim() ||
      DEFAULT_AI_IMAGE_MODEL
    );
  }

  private async resolveChatModel(modelId: number | null) {
    if (modelId !== null) {
      const model = await this.repository.findModel(modelId);
      if (model && model.type === 'TEXT') {
        return model;
      }
    }
    const fallback = await this.repository.findModelByKey(
      this.defaultModelKey(),
    );
    if (!fallback || fallback.type !== 'TEXT') {
      modelNotConfigured();
    }
    return fallback;
  }

  private async resolveGenerationImageModel(imageModelId: number | null) {
    if (imageModelId !== null) {
      const model = await this.repository.findModel(imageModelId);
      if (model && model.type === 'IMAGE') {
        return model;
      }
    }
    const fallback = await this.repository.findModelByKey(
      this.defaultImageModelKey(),
    );
    if (!fallback || fallback.type !== 'IMAGE') {
      imageModelNotConfigured();
    }
    return fallback;
  }

  private async updateGenerationStep(
    chatId: number,
    generation: { messageId: number | null; stepId: string },
    patch:
      | { status: 'done'; result: NonNullable<AiToolStep['result']> }
      | { status: 'error'; error: AiToolStepError },
  ): Promise<AiMessage | null> {
    if (generation.messageId === null) {
      return null;
    }
    const message = await this.repository.findMessage(
      chatId,
      generation.messageId,
    );
    if (!message) {
      return null;
    }
    const steps = message.steps.map((step) => {
      if (step.id !== generation.stepId) {
        return step;
      }
      if (patch.status === 'error') {
        const { result: _result, ...rest } = step;
        return {
          ...rest,
          status: 'error' as const,
          error: patch.error,
        };
      }
      const { error: _error, ...rest } = step;
      return {
        ...rest,
        status: 'done' as const,
        result: { ...step.result, ...patch.result },
      };
    });
    const updated = await this.repository.updateMessageSteps(
      message.id,
      steps,
    );
    return updated ? this.toMessage(updated) : null;
  }

  private describeImageGenerationFailure(error: unknown): {
    code: string;
    message: string;
    exception: HttpException;
  } {
    if (error instanceof AiProviderError) {
      if (error.code === 'ai_provider_unavailable') {
        const message = 'Could not reach the AI provider';
        return {
          code: 'ai_provider_unavailable',
          message,
          exception: new ServiceUnavailableException({
            message,
            errorCode: 'ai_provider_unavailable',
          }),
        };
      }
      const message = 'The AI provider returned an error';
      return {
        code: 'ai_provider_error',
        message,
        exception: new BadGatewayException({
          message,
          errorCode: 'ai_provider_error',
        }),
      };
    }
    if (error instanceof HttpException) {
      const response = error.getResponse();
      if (typeof response === 'object' && response !== null) {
        const record = response as Record<string, unknown>;
        const code =
          typeof record.errorCode === 'string'
            ? record.errorCode
            : 'image_generation_failed';
        const message =
          typeof record.message === 'string' ? record.message : error.message;
        return { code, message, exception: error };
      }
      return {
        code: 'image_generation_failed',
        message: error.message,
        exception: error,
      };
    }
    this.logger.error(
      `Image generation failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
    );
    const message = 'Image generation failed';
    return {
      code: 'image_generation_failed',
      message,
      exception: new InternalServerErrorException({
        message,
        errorCode: 'image_generation_failed',
      }),
    };
  }

  private toImageGeneration(row: {
    id: number;
    chatId: number;
    messageId: number | null;
    imageModelId: number | null;
    stepId: string;
    documentId: number;
    prompt: string;
    alt: string;
    status: AiImageGeneration['status'];
    imageId: number | null;
    errorCode: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): AiImageGeneration {
    return {
      id: row.id,
      chatId: row.chatId,
      messageId: row.messageId,
      imageModelId: row.imageModelId,
      stepId: row.stepId,
      documentId: row.documentId,
      prompt: row.prompt,
      alt: row.alt,
      status: row.status,
      imageId: row.imageId,
      errorCode: row.errorCode,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private toChatSummary(chat: StoredChatRow): AiChatSummary {
    return {
      id: chat.id,
      projectId: chat.projectId,
      modelId: chat.modelId,
      imageModelId: chat.imageModelId,
      title: chat.title,
      createdAt: chat.createdAt,
      updatedAt: chat.updatedAt,
    };
  }

  private toMessage(message: StoredMessageRow): AiMessage {
    return {
      id: message.id,
      chatId: message.chatId,
      role: message.role,
      content: message.content,
      reasoning: message.reasoning,
      steps: message.steps,
      createdAt: message.createdAt,
    };
  }

  private tryParseArguments(
    raw: string,
  ):
    | { ok: true; value: unknown }
    | { ok: false; message: string } {
    if (raw.trim().length === 0) {
      return { ok: true, value: {} };
    }
    try {
      return { ok: true, value: JSON.parse(raw) as unknown };
    } catch {
      return {
        ok: false,
        message: 'Tool arguments must be valid JSON',
      };
    }
  }

  private async executeTool(
    callId: string,
    name: string,
    rawArguments: string,
    prepared: PreparedMessage,
  ): Promise<ToolExecutionResult> {
    const parsed = this.tryParseArguments(rawArguments);
    if (!parsed.ok) {
      return this.toolError(callId, name, {}, {
        code: 'validation_failed',
        message: parsed.message,
      });
    }
    const rawInput =
      typeof parsed.value === 'object' && parsed.value !== null
        ? parsed.value
        : {};
    const input = summarizeInput(name, rawInput);

    const failValidation = (error: z.ZodError): ToolExecutionResult =>
      this.toolError(callId, name, input, {
        code: 'validation_failed',
        message: formatZodError(error),
      });
    const failCause = (error: unknown): ToolExecutionResult =>
      this.toolError(callId, name, input, this.stepError(error));

    try {
      if (name === 'list_documents') {
        const args = listDocumentsArgsSchema.safeParse(parsed.value);
        if (!args.success) {
          return failValidation(args.error);
        }
        const documents = await this.documents.listDocuments(
          prepared.slug,
          prepared.user,
        );
        return this.toolSuccess(
          callId,
          name,
          input,
          { count: documents.length },
          { documents: documents.map(serializeDocumentSummary) },
        );
      }

      if (name === 'get_document') {
        const args = getDocumentArgsSchema.safeParse(parsed.value);
        if (!args.success) {
          return failValidation(args.error);
        }
        const document = await this.documents.getDocument(
          prepared.slug,
          args.data.documentId,
          prepared.user,
        );
        return this.toolSuccess(
          callId,
          name,
          input,
          { documentId: document.id, title: document.title },
          document,
        );
      }

      if (name === 'create_document') {
        const args = createDocumentArgsSchema.safeParse(parsed.value);
        if (!args.success) {
          return failValidation(args.error);
        }
        const data = args.data;
        const type: DocumentType = data.type ?? 'NOTE';
        const dto: CreateDocumentDto = {
          ...(data.parentId !== undefined
            ? { parentId: data.parentId }
            : { sectionKey: data.sectionKey }),
          title: data.title,
          type,
          ...(data.startDate !== undefined
            ? { startDate: data.startDate }
            : {}),
          ...(data.endDate !== undefined
            ? { endDate: data.endDate }
            : {}),
        };
        let document = await this.documents.createDocument(
          prepared.slug,
          dto,
          prepared.user,
        );
        if (typeof data.content === 'string' && data.content.length > 0) {
          document = await this.documents.updateDocument(
            prepared.slug,
            document.id,
            { content: data.content },
            prepared.user,
          );
        }
        return this.toolSuccess(
          callId,
          name,
          {
            ...input,
            ...(data.parentId !== undefined ? { parentId: data.parentId } : {}),
            ...(data.sectionKey !== undefined ? { sectionKey: data.sectionKey } : {}),
            title: document.title,
            type: document.type,
          },
          { documentId: document.id, title: document.title },
          serializeDocumentResult(document, document.content.length),
        );
      }

      if (name === 'update_document') {
        const args = updateDocumentArgsSchema.safeParse(parsed.value);
        if (!args.success) {
          return failValidation(args.error);
        }
        const data = args.data;
        const dto: UpdateDocumentDto = {};
        if (data.title !== undefined) {
          dto.title = data.title;
        }
        if (data.content !== undefined) {
          dto.content = data.content;
        }
        if (data.type !== undefined) {
          dto.type = data.type;
        }
        if (data.startDate !== undefined) {
          dto.startDate = data.startDate;
        }
        if (data.endDate !== undefined) {
          dto.endDate = data.endDate;
        }
        const document = await this.documents.updateDocument(
          prepared.slug,
          data.documentId,
          dto,
          prepared.user,
        );
        return this.toolSuccess(
          callId,
          name,
          {
            ...input,
            documentId: data.documentId,
            title: document.title,
            type: document.type,
          },
          { documentId: document.id, title: document.title },
          serializeDocumentResult(document, document.content.length),
        );
      }

      if (name === 'delete_document') {
        const args = deleteDocumentArgsSchema.safeParse(parsed.value);
        if (!args.success) {
          return failValidation(args.error);
        }
        const existing = await this.documents.getDocument(
          prepared.slug,
          args.data.documentId,
          prepared.user,
        );
        await this.documents.deleteDocument(
          prepared.slug,
          args.data.documentId,
          prepared.user,
        );
        return this.toolSuccess(
          callId,
          name,
          { ...input, documentId: existing.id, title: existing.title },
          { documentId: existing.id, title: existing.title },
          { deleted: true, documentId: existing.id, title: existing.title },
        );
      }

      if (name === 'generate_image') {
        const args = generateImageArgsSchema.safeParse(parsed.value);
        if (!args.success) {
          return failValidation(args.error);
        }
        const data = args.data;
        const document = await this.documents.getDocument(
          prepared.slug,
          data.documentId,
          prepared.user,
        );
        const imageModel = await this.resolveGenerationImageModel(
          prepared.chat.imageModelId,
        );
        const alt = normalizeImageAlt(data.alt, document.title);
        const generation = await this.repository.createImageGeneration({
          chatId: prepared.chat.id,
          imageModelId: imageModel.id,
          stepId: callId,
          documentId: document.id,
          prompt: data.prompt,
          alt,
        });
        const step: AiToolStep = {
          id: callId,
          name,
          status: 'pending',
          input: {
            ...input,
            documentId: document.id,
            prompt: data.prompt,
            ...(data.alt !== undefined ? { alt: data.alt } : {}),
          },
          result: {
            documentId: document.id,
            title: document.title,
            generationId: generation.id,
            modelName: imageModel.name,
          },
        };
        return {
          step,
          modelResult: JSON.stringify({
            status: 'pending_approval',
            generationId: generation.id,
            documentId: document.id,
            documentTitle: document.title,
            alt,
            imageModel: imageModel.name,
            message:
              'The image was not generated. The user must approve the request in the chat UI before generation starts. Do not claim the image exists or add a Markdown image link yourself.',
          }),
        };
      }

      return this.toolError(callId, name, input, {
        code: 'unknown_tool',
        message: `Unknown tool: ${name}`,
      });
    } catch (error) {
      return failCause(error);
    }
  }

  private stepError(cause: unknown): AiToolStepError {
    if (cause instanceof HttpException) {
      const response = cause.getResponse();
      if (typeof response === 'object' && response !== null) {
        const record = response as Record<string, unknown>;
        const code =
          typeof record.errorCode === 'string'
            ? record.errorCode
            : 'request_failed';
        const message =
          typeof record.message === 'string'
            ? record.message
            : cause.message;
        return { code, message };
      }
      return { code: 'request_failed', message: cause.message };
    }
    this.logger.error(
      `AI tool failed: ${cause instanceof Error ? (cause.stack ?? cause.message) : String(cause)}`,
    );
    return { code: 'internal_error', message: 'Internal tool error' };
  }

  private toolSuccess(
    id: string,
    name: string,
    input: AiToolStepInput,
    result: { documentId?: number; title?: string; count?: number },
    modelPayload: unknown,
  ): ToolExecutionResult {
    const step: AiToolStep = {
      id,
      name,
      status: 'done',
      input,
      result,
    };
    return { step, modelResult: JSON.stringify(modelPayload) };
  }

  private toolError(
    id: string,
    name: string,
    input: AiToolStepInput,
    error: AiToolStepError,
  ): ToolExecutionResult {
    const step: AiToolStep = {
      id,
      name,
      status: 'error',
      input,
      error,
    };
    return {
      step,
      modelResult: JSON.stringify({
        error: error.code,
        message: error.message,
      }),
    };
  }
}
