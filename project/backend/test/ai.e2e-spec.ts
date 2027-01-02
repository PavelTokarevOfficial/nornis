import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import {
  AI_PROVIDER,
  AiProviderError,
  type AiCompletionRequest,
  type AiGeneratedImage,
  type AiImageGenerationRequest,
  type AiProvider,
  type AiProviderChunk,
} from '../src/ai/ai.provider.js';
import {
  DEFAULT_AI_IMAGE_MODEL,
  DEFAULT_AI_MODEL,
  type AiStreamEvent,
} from '../src/ai/ai.types.js';
import { configureApp } from '../src/app.setup.js';
import { MAX_GENERATED_IMAGE_BYTES } from '../src/documents/documents.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { SEED_MODELS, seedModels } from '../src/prisma/seed-models.js';
import { StorageService } from '../src/storage/storage.service.js';

interface TestUser {
  id: number;
  email: string;
  nickname: string;
  token: string;
}

interface DocumentSummaryBody {
  id: number;
  projectId: number;
  parentId: number | null;
  sectionKey: string | null;
  position: number;
  type: string;
  systemKey: string | null;
  title: string;
  startDate: string | null;
  endDate: string | null;
}

interface DocumentDetailBody extends DocumentSummaryBody {
  content: string;
}

interface ChatSummaryBody {
  id: number;
  projectId: number;
  modelId: number | null;
  imageModelId: number | null;
  title: string;
  createdAt: string;
  updatedAt: string;
}

interface AiModelBody {
  id: number;
  name: string;
  key: string;
  type: 'TEXT' | 'IMAGE';
  description: string;
  isDefault: boolean;
}

interface ChatMessageBody {
  id: number;
  chatId: number;
  role: 'USER' | 'ASSISTANT';
  content: string;
  reasoning: string;
  steps: Array<{
    id: string;
    name: string;
    status: 'running' | 'pending' | 'done' | 'error';
    input: Record<string, unknown>;
    result?: Record<string, unknown>;
    error?: { code: string; message: string };
  }>;
  createdAt: string;
}

interface ImageGenerationBody {
  id: number;
  chatId: number;
  messageId: number | null;
  imageModelId: number | null;
  stepId: string;
  documentId: number;
  prompt: string;
  alt: string;
  status: 'PENDING' | 'PROCESSING' | 'APPROVED' | 'REJECTED' | 'FAILED';
  imageId: number | null;
  errorCode: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ImageGenerationActionBody {
  generation: ImageGenerationBody;
  message: ChatMessageBody | null;
}

const GENERATED_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

interface ChatDetailBody extends ChatSummaryBody {
  messages: ChatMessageBody[];
}

class InMemoryStorage {
  readonly objects = new Map<string, { body: Buffer; contentType: string }>();

  async uploadObject(
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<void> {
    this.objects.set(key, { body: Buffer.from(body), contentType });
  }

  async getObject(key: string): Promise<Buffer | null> {
    return this.objects.get(key)?.body ?? null;
  }

  async deleteObject(key: string): Promise<void> {
    this.objects.delete(key);
  }
}

type ScriptStep = AiProviderChunk[] | Error;

class FakeAiProvider implements AiProvider {
  readonly requests: AiCompletionRequest[] = [];
  readonly imageRequests: AiImageGenerationRequest[] = [];
  imageResponse: AiGeneratedImage | Error = {
    buffer: GENERATED_PNG,
    mimeType: 'image/png',
  };
  private readonly scripts: ScriptStep[] = [];

  enqueue(...scripts: ScriptStep[]): void {
    this.scripts.push(...scripts);
  }

  reset(): void {
    this.scripts.length = 0;
    this.imageRequests.length = 0;
    this.imageResponse = { buffer: GENERATED_PNG, mimeType: 'image/png' };
  }

  async generateImage(
    requestData: AiImageGenerationRequest,
  ): Promise<AiGeneratedImage> {
    this.imageRequests.push({ ...requestData });
    if (this.imageResponse instanceof Error) {
      throw this.imageResponse;
    }
    return this.imageResponse;
  }

  async *streamChatCompletion(
    requestData: AiCompletionRequest,
  ): AsyncIterable<AiProviderChunk> {
    this.requests.push({
      ...requestData,
      messages: requestData.messages.map((message) => ({ ...message })),
    });
    const script = this.scripts.shift();
    if (!script) {
      throw new Error('No scripted AI response');
    }
    if (script instanceof Error) {
      throw script;
    }
    for (const chunk of script) {
      yield chunk;
    }
  }
}

const PASSWORD = 'correct horse battery staple';
const PASSWORD_HASHER = new PasswordHasher({ logN: 10 });

function expectError(
  body: unknown,
  statusCode: number,
  errorCode: string,
): void {
  const error = body as {
    statusCode: number;
    errorCode: string;
    message: string;
  };
  expect(error.statusCode).toBe(statusCode);
  expect(error.errorCode).toBe(errorCode);
  expect(typeof error.message).toBe('string');
}

function toolCallChunks(
  calls: Array<{ id: string; name: string; args: unknown }>,
): AiProviderChunk[] {
  const chunks: AiProviderChunk[] = [];
  for (const [index, call] of calls.entries()) {
    const raw = JSON.stringify(call.args);
    chunks.push({
      type: 'tool_call_delta',
      index,
      id: call.id,
      name: call.name,
      argumentsDelta: raw.slice(0, 7),
    });
    if (raw.length > 7) {
      chunks.push({
        type: 'tool_call_delta',
        index,
        argumentsDelta: raw.slice(7),
      });
    }
  }
  chunks.push({ type: 'finish', reason: 'tool_calls' });
  return chunks;
}

function textChunks(...parts: string[]): AiProviderChunk[] {
  const chunks: AiProviderChunk[] = [];
  const text = parts.join('');
  for (let offset = 0; offset < text.length; offset += 5) {
    chunks.push({
      type: 'content_delta',
      delta: text.slice(offset, offset + 5),
    });
  }
  chunks.push({ type: 'finish', reason: 'stop' });
  return chunks;
}

describe('AI chats (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let passwordHash: string;
  let provider: FakeAiProvider;
  let storage: InMemoryStorage;
  const createdUserIds: number[] = [];
  const createdModelKeys: string[] = [];

  async function createUser(): Promise<TestUser> {
    const email = `ai-e2e-${randomUUID()}@example.com`;
    const nickname = `ai-${randomUUID().slice(0, 12)}`;
    const user = await prisma.client.orm.public.User.create({
      email,
      nickname,
      passwordHash,
      role: 'USER',
    });
    createdUserIds.push(user.id);

    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);

    return {
      id: user.id,
      email,
      nickname,
      token: (login.body as { accessToken: string }).accessToken,
    };
  }

  function auth(token: string): { Authorization: string } {
    return { Authorization: `Bearer ${token}` };
  }

  async function createProject(
    token: string,
    title: string,
  ): Promise<{ id: number; slug: string }> {
    const response = await request(app.getHttpServer())
      .post('/api/projects')
      .set(auth(token))
      .field('title', title)
      .expect(201);
    return response.body as { id: number; slug: string };
  }

  async function addMember(
    ownerToken: string,
    slug: string,
    nickname: string,
    permission: 'READ' | 'EDIT',
  ): Promise<void> {
    await request(app.getHttpServer())
      .post(`/api/projects/${slug}/members`)
      .set(auth(ownerToken))
      .send({ nickname, permission })
      .expect(201);
  }

  async function listDocuments(
    token: string,
    slug: string,
  ): Promise<DocumentSummaryBody[]> {
    const response = await request(app.getHttpServer())
      .get(`/api/projects/${slug}/documents`)
      .set(auth(token))
      .expect(200);
    return response.body as DocumentSummaryBody[];
  }

  function section(
    documents: DocumentSummaryBody[],
    systemKey: string,
  ): DocumentSummaryBody {
    const document = documents.find((entry) => entry.systemKey === systemKey);
    if (!document) {
      throw new Error(`Missing system section ${systemKey}`);
    }
    return document;
  }

  async function createNote(
    token: string,
    slug: string,
    sectionKey: string,
    title: string,
  ): Promise<DocumentDetailBody> {
    const created = await request(app.getHttpServer())
      .post(`/api/projects/${slug}/documents`)
      .set(auth(token))
      .send({ sectionKey, title, type: 'NOTE' })
      .expect(201);
    const id = (created.body as DocumentDetailBody).id;
    const updated = await request(app.getHttpServer())
      .patch(`/api/projects/${slug}/documents/${id}`)
      .set(auth(token))
      .send({ content: 'Старый текст' })
      .expect(200);
    return updated.body as DocumentDetailBody;
  }

  async function getDocument(
    token: string,
    slug: string,
    documentId: number,
  ): Promise<DocumentDetailBody> {
    const response = await request(app.getHttpServer())
      .get(`/api/projects/${slug}/documents/${documentId}`)
      .set(auth(token))
      .expect(200);
    return response.body as DocumentDetailBody;
  }

  async function createChat(
    token: string,
    slug: string,
    body: Record<string, unknown> = {},
  ): Promise<ChatSummaryBody> {
    const response = await request(app.getHttpServer())
      .post(`/api/projects/${slug}/ai/chats`)
      .set(auth(token))
      .send(body)
      .expect(201);
    return response.body as ChatSummaryBody;
  }

  async function listModels(
    token: string,
    slug: string,
  ): Promise<AiModelBody[]> {
    const response = await request(app.getHttpServer())
      .get(`/api/projects/${slug}/ai/models`)
      .set(auth(token))
      .expect(200);
    return response.body as AiModelBody[];
  }

  async function sendMessage(
    token: string,
    slug: string,
    chatId: number,
    body: Record<string, unknown>,
  ) {
    const response = await request(app.getHttpServer())
      .post(`/api/projects/${slug}/ai/chats/${chatId}/messages`)
      .set(auth(token))
      .send(body)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    return response;
  }

  function parseEvents(body: unknown): AiStreamEvent[] {
    const raw = Buffer.isBuffer(body)
      ? body.toString('utf8')
      : typeof body === 'string'
        ? body
        : JSON.stringify(body);
    return raw
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => JSON.parse(line) as AiStreamEvent);
  }

  beforeAll(async () => {
    passwordHash = await PASSWORD_HASHER.hash(PASSWORD);
    provider = new FakeAiProvider();
    storage = new InMemoryStorage();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PasswordHasher)
      .useValue(PASSWORD_HASHER)
      .overrideProvider(StorageService)
      .useValue(storage)
      .overrideProvider(AI_PROVIDER)
      .useValue(provider)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    const seededModels = await seedModels(prisma.client, SEED_MODELS);
    createdModelKeys.push(...seededModels.created);
  });

  beforeEach(() => {
    provider.requests.length = 0;
    provider.reset();
    storage.objects.clear();
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.client.orm.public.Project.where((project) =>
        project.ownerId.in(createdUserIds),
      ).deleteAll();
      await prisma.client.orm.public.RefreshToken.where((token) =>
        token.userId.in(createdUserIds.map(String)),
      ).deleteAll();
      await prisma.client.orm.public.User.where((user) =>
        user.id.in(createdUserIds),
      ).deleteAll();
    }
    if (createdModelKeys.length > 0) {
      await prisma.client.orm.public.AiModel.where((model) =>
        model.key.in(createdModelKeys),
      ).deleteAll();
    }
    await app.close();
  });

  it('streams tool-driven document creation, updates and deletion with persisted steps', async () => {
    const owner = await createUser();
    const project = await createProject(owner.token, 'Пустынный мир');
    const initial = await listDocuments(owner.token, project.slug);
    const description = section(initial, 'PROJECT_DESCRIPTION');
    const environment = section(initial, 'ENVIRONMENT');
    const plot = section(initial, 'PLOT');
    const note = await createNote(
      owner.token,
      project.slug,
      description.systemKey!,
      'Заметка',
    );

    const models = await listModels(owner.token, project.slug);
    const defaultModel = models.find((model) => model.key === DEFAULT_AI_MODEL);
    const defaultImageModel = models.find(
      (model) => model.key === DEFAULT_AI_IMAGE_MODEL,
    );
    expect(defaultModel?.isDefault).toBe(true);
    expect(defaultImageModel).toMatchObject({
      type: 'IMAGE',
      isDefault: true,
    });

    const chat = await createChat(owner.token, project.slug);
    expect(chat).toMatchObject({
      projectId: project.id,
      modelId: defaultModel?.id,
      imageModelId: defaultImageModel?.id,
      title: '',
    });

    const listBefore = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats`)
      .set(auth(owner.token))
      .expect(200);
    expect(listBefore.body).toEqual([
      expect.objectContaining({ id: chat.id, title: '' }),
    ]);

    provider.enqueue(
      [
        {
          type: 'reasoning_delta',
          delta: 'Пользователю нужен мир ',
        },
        {
          type: 'reasoning_delta',
          delta: 'и история в одном запросе.',
        },
        {
          type: 'content_delta',
          delta: 'Работаю над миром. ',
        },
        ...toolCallChunks([
          {
            id: 'call_1',
            name: 'create_document',
            args: {
              sectionKey: environment.systemKey,
              title: 'Пустынный мир',
              type: 'TIMELINE',
              content: '# Мир пустыни\n\nПланета песков.',
            },
          },
          {
            id: 'call_2',
            name: 'create_document',
            args: {
              sectionKey: plot.systemKey,
              title: 'История механика',
              type: 'STORY',
              startDate: '2026-01-01',
              endDate: '2026-01-10',
              content: '# История\n\nМальчик чинит спидеры.',
            },
          },
          {
            id: 'call_3',
            name: 'update_document',
            args: {
              documentId: note.id,
              content: 'Новый текст заметки',
            },
          },
        ]),
      ],
      [
        { type: 'reasoning_delta', delta: 'Документы созданы, ' },
        { type: 'reasoning_delta', delta: 'можно ответить кратко.' },
        ...textChunks('Готово: мир и история созданы.'),
      ],
    );

    const userPrompt =
      '  нужно сделать историю про мальчика, который живёт на пустынной планете и чинит спидеры  ';
    const sent = await sendMessage(owner.token, project.slug, chat.id, {
      content: userPrompt,
      currentDocumentId: note.id,
    });
    expect(sent.status).toBe(200);
    expect(sent.headers['content-type']).toContain('application/x-ndjson');

    const events = parseEvents(sent.body);
    const types = events.map((event) => event.type);
    expect(types[0]).toBe('chat_updated');
    expect(types[1]).toBe('user_message');
    expect(types).toContain('reasoning_delta');
    expect(types).toContain('tool_start');
    expect(types).toContain('tool_end');
    expect(types).toContain('assistant_delta');
    expect(types[types.length - 1]).toBe('assistant_message');

    const running = events.filter(
      (event): event is Extract<AiStreamEvent, { type: 'tool_start' }> =>
        event.type === 'tool_start',
    );
    expect(running.map((event) => event.step.id)).toEqual([
      'call_1',
      'call_2',
      'call_3',
    ]);
    expect(running.every((event) => event.step.status === 'running')).toBe(
      true,
    );
    const finished = events.filter(
      (event): event is Extract<AiStreamEvent, { type: 'tool_end' }> =>
        event.type === 'tool_end',
    );
    expect(finished.map((event) => event.step.status)).toEqual([
      'done',
      'done',
      'done',
    ]);

    const chatUpdated = events.find(
      (event): event is Extract<AiStreamEvent, { type: 'chat_updated' }> =>
        event.type === 'chat_updated',
    );
    expect(chatUpdated?.chat.title).toBe(
      userPrompt.trim().replace(/\s+/g, ' '),
    );
    const deltas = events
      .filter(
        (event): event is Extract<AiStreamEvent, { type: 'assistant_delta' }> =>
          event.type === 'assistant_delta',
      )
      .map((event) => event.delta)
      .join('');
    expect(deltas).toBe('Работаю над миром. Готово: мир и история созданы.');
    const reasoningDeltas = events
      .filter(
        (event): event is Extract<AiStreamEvent, { type: 'reasoning_delta' }> =>
          event.type === 'reasoning_delta',
      )
      .map((event) => event.delta)
      .join('');
    expect(reasoningDeltas).toBe(
      'Пользователю нужен мир и история в одном запросе.\n\nДокументы созданы, можно ответить кратко.',
    );
    const assistantEvent = events[events.length - 1];
    if (assistantEvent?.type !== 'assistant_message') {
      throw new Error('Expected final assistant_message event');
    }
    expect(assistantEvent.message).toMatchObject({
      role: 'ASSISTANT',
      content: 'Работаю над миром. Готово: мир и история созданы.',
      reasoning:
        'Пользователю нужен мир и история в одном запросе.\n\nДокументы созданы, можно ответить кратко.',
    });
    expect(assistantEvent.message.steps).toHaveLength(3);
    expect(assistantEvent.message.steps[0]).toMatchObject({
      id: 'call_1',
      name: 'create_document',
      status: 'done',
      input: {
        sectionKey: 'ENVIRONMENT',
        title: 'Пустынный мир',
        type: 'TIMELINE',
      },
      result: { title: 'Пустынный мир' },
    });
    expect(assistantEvent.message.steps[2]).toMatchObject({
      id: 'call_3',
      name: 'update_document',
      status: 'done',
      input: { documentId: note.id },
      result: { documentId: note.id, title: 'Заметка' },
    });

    expect(provider.requests).toHaveLength(2);
    const firstRequest = provider.requests[0];
    expect(firstRequest?.model).toBe(DEFAULT_AI_MODEL);
    expect(firstRequest?.tools?.map((tool) => tool.function.name)).toEqual([
      'list_documents',
      'get_document',
      'create_document',
      'update_document',
      'delete_document',
      'generate_image',
    ]);
    const systemMessage = firstRequest?.messages[0];
    expect(systemMessage?.role).toBe('system');
    expect(String(systemMessage?.content)).toContain(
      `Currently open document: #${note.id}`,
    );
    expect(String(systemMessage?.content)).toContain('Старый текст');
    expect(String(systemMessage?.content)).toContain(`#${environment.id}`);
    expect(String(systemMessage?.content)).toContain('sectionKey');

    const secondRequest = provider.requests[1];
    const assistantToolMessage = secondRequest?.messages.find(
      (message) =>
        message.role === 'assistant' &&
        Array.isArray(message.tool_calls) &&
        message.tool_calls.length === 3,
    );
    expect(assistantToolMessage).toBeDefined();
    expect(
      secondRequest?.messages.filter((message) => message.role === 'tool'),
    ).toHaveLength(3);

    const documentsAfter = await listDocuments(owner.token, project.slug);
    const world = documentsAfter.find(
      (document) =>
        document.title === 'Пустынный мир' && document.type === 'TIMELINE',
    );
    expect(world).toMatchObject({
      parentId: null,
      sectionKey: 'ENVIRONMENT',
      type: 'TIMELINE',
      startDate: null,
      endDate: null,
    });
    const story = documentsAfter.find(
      (document) => document.title === 'История механика',
    );
    expect(story).toMatchObject({
      parentId: null,
      sectionKey: 'PLOT',
      type: 'STORY',
      startDate: '2026-01-01',
      endDate: '2026-01-10',
    });
    if (!world || !story) {
      throw new Error('Expected AI-created documents');
    }
    expect(
      (await getDocument(owner.token, project.slug, world.id)).content,
    ).toBe('# Мир пустыни\n\nПланета песков.');
    expect(
      (await getDocument(owner.token, project.slug, story.id)).content,
    ).toBe('# История\n\nМальчик чинит спидеры.');
    expect(
      (await getDocument(owner.token, project.slug, note.id)).content,
    ).toBe('Новый текст заметки');

    const detail = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .expect(200);
    const detailBody = detail.body as ChatDetailBody;
    expect(detailBody.messages).toHaveLength(2);
    expect(detailBody.messages[0]).toMatchObject({
      role: 'USER',
      content: userPrompt.trim(),
      reasoning: '',
      steps: [],
    });
    expect(detailBody.messages[1]).toMatchObject({
      role: 'ASSISTANT',
      content: 'Работаю над миром. Готово: мир и история созданы.',
      reasoning:
        'Пользователю нужен мир и история в одном запросе.\n\nДокументы созданы, можно ответить кратко.',
    });
    expect(detailBody.messages[1]?.steps).toHaveLength(3);

    provider.enqueue(
      toolCallChunks([
        {
          id: 'call_4',
          name: 'delete_document',
          args: { documentId: story.id },
        },
        {
          id: 'call_5',
          name: 'delete_document',
          args: { documentId: 999999 },
        },
        {
          id: 'call_6',
          name: 'update_document',
          args: { documentId: description.id, title: 'Взлом' },
        },
        {
          id: 'call_7',
          name: 'update_document',
          args: { documentId: description.id, content: 'Новое описание' },
        },
      ]),
      textChunks('История удалена; остальные операции не выполнены.'),
    );

    const secondSent = await sendMessage(owner.token, project.slug, chat.id, {
      content: 'Удали историю',
    });
    expect(secondSent.status).toBe(200);
    const secondEvents = parseEvents(secondSent.body);
    const finalMessageEvent = secondEvents[secondEvents.length - 1];
    if (finalMessageEvent?.type !== 'assistant_message') {
      throw new Error('Expected final assistant_message event');
    }
    expect(finalMessageEvent.message.steps).toMatchObject([
      {
        id: 'call_4',
        name: 'delete_document',
        status: 'done',
        result: { documentId: story.id, title: 'История механика' },
      },
      {
        id: 'call_5',
        name: 'delete_document',
        status: 'error',
        error: { code: 'document_not_found' },
      },
      {
        id: 'call_6',
        name: 'update_document',
        status: 'error',
        error: { code: 'document_system_protected' },
      },
      {
        id: 'call_7',
        name: 'update_document',
        status: 'done',
        result: { documentId: description.id, title: 'Описание проекта' },
      },
    ]);
    expect(
      (await getDocument(owner.token, project.slug, description.id)).content,
    ).toBe('Новое описание');
    const secondToolEnds = secondEvents.filter(
      (event): event is Extract<AiStreamEvent, { type: 'tool_end' }> =>
        event.type === 'tool_end',
    );
    expect(secondToolEnds.map((event) => event.step.status)).toEqual([
      'done',
      'error',
      'error',
      'done',
    ]);

    const documentsAfterDelete = await listDocuments(owner.token, project.slug);
    expect(
      documentsAfterDelete.some((document) => document.id === story.id),
    ).toBe(false);

    expect(provider.requests).toHaveLength(4);
    const secondSendFirstRequest = provider.requests[2];
    const historyMessages = secondSendFirstRequest?.messages ?? [];
    expect(historyMessages.map((message) => message.role)).toEqual([
      'system',
      'user',
      'assistant',
      'user',
    ]);
    expect(String(historyMessages[0]?.content)).toContain('История механика');
    expect(String(historyMessages[0]?.content)).toContain(
      'No document is currently open.',
    );
    expect(String(historyMessages[2]?.content)).toContain('[Tool activity]');
    expect(String(historyMessages[2]?.content)).toContain('create_document');
    expect(String(historyMessages[2]?.content)).not.toContain(
      'Пользователю нужен мир и история в одном запросе.',
    );
    expect(historyMessages[3]).toEqual({
      role: 'user',
      content: 'Удали историю',
    });

    const secondSendToolResultRequest = provider.requests[3];
    const toolResults = secondSendToolResultRequest?.messages.filter(
      (message) => message.role === 'tool',
    );
    expect(toolResults).toHaveLength(4);
    expect(String(toolResults?.[0]?.content)).toContain('"deleted":true');
    expect(String(toolResults?.[1]?.content)).toContain('document_not_found');
    expect(String(toolResults?.[2]?.content)).toContain(
      'document_system_protected',
    );
    expect(String(toolResults?.[3]?.content)).toContain('"contentLength"');

    const finalDetail = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .expect(200);
    const finalMessages = (finalDetail.body as ChatDetailBody).messages;
    expect(finalMessages).toHaveLength(4);
    expect(finalMessages[3]?.steps.map((step) => step.status)).toEqual([
      'done',
      'error',
      'error',
      'done',
    ]);
  });

  it('keeps chats personal and limits AI access to owner and EDIT members', async () => {
    const owner = await createUser();
    const editor = await createUser();
    const reader = await createUser();
    const outsider = await createUser();
    const project = await createProject(owner.token, 'Личные чаты');
    await addMember(owner.token, project.slug, editor.nickname, 'EDIT');
    await addMember(owner.token, project.slug, reader.nickname, 'READ');

    const ownerChat = await createChat(owner.token, project.slug);
    const editorChat = await createChat(editor.token, project.slug, {
      title: 'Мой чат',
    });
    expect(editorChat.title).toBe('Мой чат');

    const ownerList = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats`)
      .set(auth(owner.token))
      .expect(200);
    expect(ownerList.body).toEqual([
      expect.objectContaining({ id: ownerChat.id }),
    ]);

    const editorList = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats`)
      .set(auth(editor.token))
      .expect(200);
    expect(editorList.body).toEqual([
      expect.objectContaining({ id: editorChat.id, title: 'Мой чат' }),
    ]);

    const editorOwn = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats/${editorChat.id}`)
      .set(auth(editor.token))
      .expect(200);
    expect((editorOwn.body as ChatDetailBody).messages).toEqual([]);

    const editorReadingOwner = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats/${ownerChat.id}`)
      .set(auth(editor.token))
      .expect(404);
    expectError(editorReadingOwner.body, 404, 'ai_chat_not_found');

    const ownerReadingEditor = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats/${editorChat.id}`)
      .set(auth(owner.token))
      .expect(404);
    expectError(ownerReadingEditor.body, 404, 'ai_chat_not_found');

    const editorDeletingOwner = await request(app.getHttpServer())
      .delete(`/api/projects/${project.slug}/ai/chats/${ownerChat.id}`)
      .set(auth(editor.token))
      .expect(404);
    expectError(editorDeletingOwner.body, 404, 'ai_chat_not_found');

    const editorUpdatingOwner = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/ai/chats/${ownerChat.id}`)
      .set(auth(editor.token))
      .send({ modelId: ownerChat.modelId })
      .expect(404);
    expectError(editorUpdatingOwner.body, 404, 'ai_chat_not_found');

    for (const member of [reader, outsider]) {
      const listForbidden = await request(app.getHttpServer())
        .get(`/api/projects/${project.slug}/ai/chats`)
        .set(auth(member.token))
        .expect(403);
      expectError(listForbidden.body, 403, 'edit_forbidden');

      const modelsForbidden = await request(app.getHttpServer())
        .get(`/api/projects/${project.slug}/ai/models`)
        .set(auth(member.token))
        .expect(403);
      expectError(modelsForbidden.body, 403, 'edit_forbidden');

      const createForbidden = await request(app.getHttpServer())
        .post(`/api/projects/${project.slug}/ai/chats`)
        .set(auth(member.token))
        .send({})
        .expect(403);
      expectError(createForbidden.body, 403, 'edit_forbidden');

      const messageForbidden = await request(app.getHttpServer())
        .post(
          `/api/projects/${project.slug}/ai/chats/${editorChat.id}/messages`,
        )
        .set(auth(member.token))
        .send({ content: 'Привет' })
        .expect(403);
      expectError(messageForbidden.body, 403, 'edit_forbidden');
    }

    await request(app.getHttpServer())
      .delete(`/api/projects/${project.slug}/ai/chats/${ownerChat.id}`)
      .set(auth(owner.token))
      .expect(204);
    const deleted = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats/${ownerChat.id}`)
      .set(auth(owner.token))
      .expect(404);
    expectError(deleted.body, 404, 'ai_chat_not_found');

    provider.enqueue(textChunks('Ответ'), textChunks('Ещё ответ'));
    const editorSent = await sendMessage(
      editor.token,
      project.slug,
      editorChat.id,
      { content: 'Привет' },
    );
    expect(editorSent.status).toBe(200);

    const readerOwnMessages = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats/${editorChat.id}`)
      .set(auth(reader.token))
      .expect(403);
    expectError(readerOwnMessages.body, 403, 'edit_forbidden');

    await request(app.getHttpServer())
      .delete(`/api/projects/${project.slug}/ai/chats/${editorChat.id}`)
      .set(auth(editor.token))
      .expect(204);
    const deletedEditorChat = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats/${editorChat.id}`)
      .set(auth(editor.token))
      .expect(404);
    expectError(deletedEditorChat.body, 404, 'ai_chat_not_found');
  });

  it('lists seeded models, stores chat model selection and sends the selected key', async () => {
    const owner = await createUser();
    const editor = await createUser();
    const reader = await createUser();
    const outsider = await createUser();
    const project = await createProject(owner.token, 'Выбор модели');
    await addMember(owner.token, project.slug, editor.nickname, 'EDIT');
    await addMember(owner.token, project.slug, reader.nickname, 'READ');

    const models = await listModels(owner.token, project.slug);
    expect(models.map((model) => model.key)).toEqual(
      expect.arrayContaining(SEED_MODELS.map((model) => model.key)),
    );
    const current = models.find((model) => model.key === DEFAULT_AI_MODEL);
    const cheaper = models.find(
      (model) => model.key === 'deepseek/deepseek-v4-flash',
    );
    expect(current).toMatchObject({
      id: expect.any(Number),
      name: expect.any(String),
      isDefault: true,
    });
    expect(cheaper).toMatchObject({
      id: expect.any(Number),
      name: expect.any(String),
      isDefault: false,
    });
    expect(cheaper!.id).not.toBe(current!.id);

    const editorModels = await listModels(editor.token, project.slug);
    expect(editorModels.map((model) => model.id)).toEqual(
      expect.arrayContaining([current!.id, cheaper!.id]),
    );

    for (const member of [reader, outsider]) {
      const forbidden = await request(app.getHttpServer())
        .get(`/api/projects/${project.slug}/ai/models`)
        .set(auth(member.token))
        .expect(403);
      expectError(forbidden.body, 403, 'edit_forbidden');
    }

    const chat = await createChat(owner.token, project.slug, {
      modelId: cheaper!.id,
    });
    expect(chat.modelId).toBe(cheaper!.id);

    provider.enqueue(textChunks('Ответ дешёвой модели.'));
    const cheaperSent = await sendMessage(owner.token, project.slug, chat.id, {
      content: 'Привет',
    });
    expect(cheaperSent.status).toBe(200);
    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0]?.model).toBe(cheaper!.key);

    const patched = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .send({ modelId: current!.id })
      .expect(200);
    expect(patched.body).toMatchObject({
      id: chat.id,
      modelId: current!.id,
    });

    provider.enqueue(textChunks('Ответ текущей модели.'));
    const currentSent = await sendMessage(owner.token, project.slug, chat.id, {
      content: 'Ещё раз',
    });
    expect(currentSent.status).toBe(200);
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1]?.model).toBe(current!.key);

    const detail = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .expect(200);
    expect(detail.body).toMatchObject({ modelId: current!.id });

    const missingCreateModel = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/ai/chats`)
      .set(auth(owner.token))
      .send({ modelId: 999999999 })
      .expect(404);
    expectError(missingCreateModel.body, 404, 'ai_model_not_found');

    const missingPatchModel = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .send({ modelId: 999999999 })
      .expect(404);
    expectError(missingPatchModel.body, 404, 'ai_model_not_found');

    const invalidPatchModel = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .send({ modelId: 0 })
      .expect(400);
    expectError(invalidPatchModel.body, 400, 'validation_failed');

    const emptyPatch = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .send({})
      .expect(400);
    expectError(emptyPatch.body, 400, 'validation_failed');
  });

  it('validates requests, reports stream failures and handles invalid tool arguments', async () => {
    const owner = await createUser();
    const project = await createProject(owner.token, 'Ошибки');
    const chat = await createChat(owner.token, project.slug);

    const tooLongTitle = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/ai/chats`)
      .set(auth(owner.token))
      .send({ title: 'x'.repeat(121) })
      .expect(400);
    expectError(tooLongTitle.body, 400, 'validation_failed');

    const emptyContent = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/ai/chats/${chat.id}/messages`)
      .set(auth(owner.token))
      .send({ content: '   ' })
      .expect(400);
    expectError(emptyContent.body, 400, 'validation_failed');

    const invalidDocumentId = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/ai/chats/${chat.id}/messages`)
      .set(auth(owner.token))
      .send({ content: 'Привет', currentDocumentId: 0 })
      .expect(400);
    expectError(invalidDocumentId.body, 400, 'validation_failed');

    const extraField = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/ai/chats/${chat.id}/messages`)
      .set(auth(owner.token))
      .send({ content: 'Привет', unknown: true })
      .expect(400);
    expectError(extraField.body, 400, 'validation_failed');

    const missingChat = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/ai/chats/999999/messages`)
      .set(auth(owner.token))
      .send({ content: 'Привет' })
      .expect(404);
    expectError(missingChat.body, 404, 'ai_chat_not_found');

    const missingProject = await request(app.getHttpServer())
      .post('/api/projects/no-such-project/ai/chats')
      .set(auth(owner.token))
      .send({})
      .expect(404);
    expectError(missingProject.body, 404, 'project_not_found');

    provider.enqueue(new AiProviderError('ai_provider_unavailable', 'down'));
    const failedSend = await sendMessage(owner.token, project.slug, chat.id, {
      content: 'Ответь',
    });
    expect(failedSend.status).toBe(200);
    const failedEvents = parseEvents(failedSend.body);
    expect(failedEvents.map((event) => event.type)).toContain('user_message');
    const errorEvent = failedEvents.find(
      (event): event is Extract<AiStreamEvent, { type: 'error' }> =>
        event.type === 'error',
    );
    expect(errorEvent?.error).toMatchObject({
      code: 'ai_provider_unavailable',
    });
    expect(
      failedEvents.some((event) => event.type === 'assistant_message'),
    ).toBe(false);
    const afterFailure = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .expect(200);
    expect((afterFailure.body as ChatDetailBody).messages).toHaveLength(1);
    expect((afterFailure.body as ChatDetailBody).messages[0]?.role).toBe(
      'USER',
    );

    const initial = await listDocuments(owner.token, project.slug);
    const description = section(initial, 'PROJECT_DESCRIPTION');
    provider.enqueue(
      toolCallChunks([
        {
          id: 'call_bad',
          name: 'create_document',
          args: {
            sectionKey: description.systemKey,
            title: 'Неверный тип',
            type: 'SECTION',
          },
        },
        {
          id: 'call_unknown',
          name: 'unknown_tool',
          args: {},
        },
      ]),
      textChunks('Не удалось создать документ.'),
    );
    const invalidToolSend = await sendMessage(
      owner.token,
      project.slug,
      chat.id,
      { content: 'Создай раздел' },
    );
    expect(invalidToolSend.status).toBe(200);
    const invalidToolEvents = parseEvents(invalidToolSend.body);
    const toolEnds = invalidToolEvents.filter(
      (event): event is Extract<AiStreamEvent, { type: 'tool_end' }> =>
        event.type === 'tool_end',
    );
    expect(toolEnds).toHaveLength(2);
    expect(toolEnds[0]?.step).toMatchObject({
      status: 'error',
      error: { code: 'validation_failed' },
    });
    expect(toolEnds[1]?.step).toMatchObject({
      status: 'error',
      error: { code: 'unknown_tool' },
    });
    const documentsAfter = await listDocuments(owner.token, project.slug);
    expect(documentsAfter).toHaveLength(3);
  });
  it('exposes model types and stores separate text and image model selections', async () => {
    const owner = await createUser();
    const project = await createProject(owner.token, 'Модели изображений');

    const models = await listModels(owner.token, project.slug);
    const textModel = models.find((model) => model.key === DEFAULT_AI_MODEL);
    const cheaperText = models.find(
      (model) => model.key === 'deepseek/deepseek-v4-flash',
    );
    const imageTurbo = models.find(
      (model) => model.key === 'qwen/qwen-image-2.1-turbo',
    );
    const imageThree = models.find(
      (model) => model.key === 'qwen/qwen-image-3',
    );
    expect(textModel).toMatchObject({
      type: 'TEXT',
      isDefault: true,
      description: expect.any(String),
    });
    expect(cheaperText).toMatchObject({ type: 'TEXT', isDefault: false });
    expect(imageTurbo).toMatchObject({
      type: 'IMAGE',
      isDefault: true,
      description: expect.stringContaining('600 ₽'),
    });
    expect(imageThree).toMatchObject({
      type: 'IMAGE',
      isDefault: false,
      description: expect.stringContaining('968.42 ₽'),
    });

    const chat = await createChat(owner.token, project.slug, {
      modelId: cheaperText!.id,
      imageModelId: imageThree!.id,
    });
    expect(chat).toMatchObject({
      modelId: cheaperText!.id,
      imageModelId: imageThree!.id,
    });

    const patchedImage = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .send({ imageModelId: imageTurbo!.id })
      .expect(200);
    expect(patchedImage.body).toMatchObject({
      id: chat.id,
      modelId: cheaperText!.id,
      imageModelId: imageTurbo!.id,
    });

    const patchedText = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .send({ modelId: textModel!.id })
      .expect(200);
    expect(patchedText.body).toMatchObject({
      id: chat.id,
      modelId: textModel!.id,
      imageModelId: imageTurbo!.id,
    });

    const textAsImage = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/ai/chats`)
      .set(auth(owner.token))
      .send({ imageModelId: textModel!.id })
      .expect(400);
    expectError(textAsImage.body, 400, 'ai_model_type_mismatch');

    const imageAsText = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/ai/chats`)
      .set(auth(owner.token))
      .send({ modelId: imageTurbo!.id })
      .expect(400);
    expectError(imageAsText.body, 400, 'ai_model_type_mismatch');

    const missingImage = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .send({ imageModelId: 999999999 })
      .expect(404);
    expectError(missingImage.body, 404, 'ai_model_not_found');

    const invalidImage = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .send({ imageModelId: 0 })
      .expect(400);
    expectError(invalidImage.body, 400, 'validation_failed');
  });

  it('requires explicit approval before generating an image and inserts it at the document start', async () => {
    const owner = await createUser();
    const project = await createProject(owner.token, 'Портрет героя');
    const models = await listModels(owner.token, project.slug);
    const imageThree = models.find(
      (model) => model.key === 'qwen/qwen-image-3',
    )!;
    const initial = await listDocuments(owner.token, project.slug);
    const environment = section(initial, 'ENVIRONMENT');
    const created = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/documents`)
      .set(auth(owner.token))
      .send({
        sectionKey: environment.systemKey,
        title: 'Аэлита',
        type: 'CHARACTER',
      })
      .expect(201);
    const documentId = (created.body as DocumentDetailBody).id;
    const originalContent =
      '# Аэлита\n\nВысокая исследовательница с медной кожей и короткими тёмными волосами.';
    await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/documents/${documentId}`)
      .set(auth(owner.token))
      .send({ content: originalContent })
      .expect(200);

    const chat = await createChat(owner.token, project.slug);
    await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .send({ imageModelId: imageThree.id })
      .expect(200);

    const prompt =
      'Портрет Аэлиты: высокая исследовательница с медной кожей, короткими тёмными волосами, в рабочем скафандре, мягкий свет, детализированный цифровой рисунок';
    provider.enqueue(
      toolCallChunks([
        {
          id: 'call_read',
          name: 'get_document',
          args: { documentId },
        },
      ]),
      toolCallChunks([
        {
          id: 'call_image',
          name: 'generate_image',
          args: { documentId, prompt, alt: 'Портрет Аэлиты' },
        },
      ]),
      textChunks('Запрос на изображение создан и ждёт вашего подтверждения.'),
    );

    const sent = await sendMessage(owner.token, project.slug, chat.id, {
      content: 'Создай портрет Аэлиты по описанию из документа',
      currentDocumentId: documentId,
    });
    expect(sent.status).toBe(200);
    const events = parseEvents(sent.body);
    const imageEnd = events.find(
      (event): event is Extract<AiStreamEvent, { type: 'tool_end' }> =>
        event.type === 'tool_end' && event.step.name === 'generate_image',
    );
    expect(imageEnd?.step).toMatchObject({
      id: 'call_image',
      status: 'pending',
      input: { documentId, prompt, alt: 'Портрет Аэлиты' },
      result: {
        documentId,
        title: 'Аэлита',
        generationId: expect.any(Number),
        modelName: 'Qwen Image 3',
      },
    });
    const generationId = imageEnd?.step.result?.generationId as number;
    expect(typeof generationId).toBe('number');
    expect(provider.imageRequests).toHaveLength(0);
    expect(String(provider.requests[0]?.messages[0]?.content)).toContain(
      'Image generation rules',
    );
    expect(String(provider.requests[0]?.messages[0]?.content)).toContain(
      'Never call generate_image automatically',
    );
    const pendingToolMessage = provider.requests[2]?.messages.find(
      (message) => message.role === 'tool' && message.name === 'generate_image',
    );
    expect(String(pendingToolMessage?.content)).toContain('pending_approval');
    expect(String(pendingToolMessage?.content)).toContain(
      'must approve the request',
    );

    expect(
      (await getDocument(owner.token, project.slug, documentId)).content,
    ).toBe(originalContent);
    expect(
      await prisma.client.orm.public.DocumentImage.where({
        documentId,
      }).all(),
    ).toHaveLength(0);

    const detailBefore = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .expect(200);
    const assistantMessage = (
      detailBefore.body as ChatDetailBody
    ).messages.find((message) => message.role === 'ASSISTANT');
    expect(
      assistantMessage?.steps.find((step) => step.id === 'call_image'),
    ).toMatchObject({
      status: 'pending',
      result: { generationId, documentId, title: 'Аэлита' },
    });

    const approved = await request(app.getHttpServer())
      .post(
        `/api/projects/${project.slug}/ai/chats/${chat.id}/image-generations/${generationId}/approve`,
      )
      .set(auth(owner.token))
      .expect(200);
    const approvedBody = approved.body as ImageGenerationActionBody;
    expect(approvedBody.generation).toMatchObject({
      id: generationId,
      chatId: chat.id,
      messageId: assistantMessage!.id,
      imageModelId: imageThree.id,
      stepId: 'call_image',
      documentId,
      prompt,
      alt: 'Портрет Аэлиты',
      status: 'APPROVED',
      imageId: expect.any(Number),
      errorCode: null,
    });
    const imageId = approvedBody.generation.imageId!;
    expect(provider.imageRequests).toEqual([{ model: imageThree.key, prompt }]);
    expect(
      approvedBody.message?.steps.find((step) => step.id === 'call_image'),
    ).toMatchObject({
      status: 'done',
      result: {
        generationId,
        documentId,
        title: 'Аэлита',
        imageId,
        url: `/api/document-images/${imageId}`,
        modelName: 'Qwen Image 3',
      },
    });

    const updatedContent = (
      await getDocument(owner.token, project.slug, documentId)
    ).content;
    expect(updatedContent).toBe(
      `![Портрет Аэлиты](/api/document-images/${imageId})\n\n${originalContent}`,
    );
    const storedImages = await prisma.client.orm.public.DocumentImage.where({
      documentId,
    }).all();
    expect(storedImages).toHaveLength(1);
    expect(storedImages[0]?.storageKey).toMatch(
      new RegExp(`^projects/${project.id}/documents/`),
    );
    expect(storage.objects.get(storedImages[0]!.storageKey)).toEqual({
      body: GENERATED_PNG,
      contentType: 'image/png',
    });

    const imageResponse = await request(app.getHttpServer())
      .get(`/api/document-images/${imageId}`)
      .set(auth(owner.token))
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(imageResponse.headers['content-type']).toContain('image/png');
    expect(imageResponse.body).toEqual(GENERATED_PNG);

    const secondApprove = await request(app.getHttpServer())
      .post(
        `/api/projects/${project.slug}/ai/chats/${chat.id}/image-generations/${generationId}/approve`,
      )
      .set(auth(owner.token))
      .expect(409);
    expectError(secondApprove.body, 409, 'ai_image_generation_not_pending');
    expect(provider.imageRequests).toHaveLength(1);

    provider.enqueue(
      toolCallChunks([
        {
          id: 'call_image_2',
          name: 'generate_image',
          args: { documentId, prompt: 'Другой портрет', alt: 'Другой портрет' },
        },
      ]),
      textChunks('Ещё один запрос ждёт подтверждения.'),
    );
    const secondSent = await sendMessage(owner.token, project.slug, chat.id, {
      content: 'Сделай ещё вариант',
    });
    const secondEvents = parseEvents(secondSent.body);
    const secondImageEnd = secondEvents.find(
      (event): event is Extract<AiStreamEvent, { type: 'tool_end' }> =>
        event.type === 'tool_end' && event.step.name === 'generate_image',
    );
    const secondGenerationId = secondImageEnd?.step.result
      ?.generationId as number;
    const rejected = await request(app.getHttpServer())
      .post(
        `/api/projects/${project.slug}/ai/chats/${chat.id}/image-generations/${secondGenerationId}/reject`,
      )
      .set(auth(owner.token))
      .expect(200);
    const rejectedBody = rejected.body as ImageGenerationActionBody;
    expect(rejectedBody.generation).toMatchObject({
      id: secondGenerationId,
      status: 'REJECTED',
      imageId: null,
    });
    expect(
      rejectedBody.message?.steps.find((step) => step.id === 'call_image_2'),
    ).toMatchObject({
      status: 'error',
      error: { code: 'image_generation_rejected' },
    });
    expect(provider.imageRequests).toHaveLength(1);
    expect(
      (await getDocument(owner.token, project.slug, documentId)).content,
    ).toBe(updatedContent);

    const approveRejected = await request(app.getHttpServer())
      .post(
        `/api/projects/${project.slug}/ai/chats/${chat.id}/image-generations/${secondGenerationId}/approve`,
      )
      .set(auth(owner.token))
      .expect(409);
    expectError(approveRejected.body, 409, 'ai_image_generation_not_pending');

    provider.enqueue(
      toolCallChunks([
        {
          id: 'call_image_3',
          name: 'generate_image',
          args: { documentId, prompt: 'Третий портрет', alt: 'Третий портрет' },
        },
      ]),
      textChunks('Третий запрос ждёт подтверждения.'),
    );
    const thirdSent = await sendMessage(owner.token, project.slug, chat.id, {
      content: 'Попробуй ещё',
    });
    const thirdEvents = parseEvents(thirdSent.body);
    const thirdImageEnd = thirdEvents.find(
      (event): event is Extract<AiStreamEvent, { type: 'tool_end' }> =>
        event.type === 'tool_end' && event.step.name === 'generate_image',
    );
    const thirdGenerationId = thirdImageEnd?.step.result
      ?.generationId as number;
    provider.imageResponse = new AiProviderError(
      'ai_provider_error',
      'secret upstream details',
    );
    const failedApprove = await request(app.getHttpServer())
      .post(
        `/api/projects/${project.slug}/ai/chats/${chat.id}/image-generations/${thirdGenerationId}/approve`,
      )
      .set(auth(owner.token))
      .expect(502);
    expectError(failedApprove.body, 502, 'ai_provider_error');
    expect(JSON.stringify(failedApprove.body)).not.toContain(
      'secret upstream details',
    );
    const failedRow = await prisma.client.orm.public.AiImageGeneration.where({
      id: thirdGenerationId,
    }).first();
    expect(failedRow).toMatchObject({
      status: 'FAILED',
      errorCode: 'ai_provider_error',
      imageId: null,
    });
    const detailAfterFailure = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/ai/chats/${chat.id}`)
      .set(auth(owner.token))
      .expect(200);
    const failedMessage = (
      detailAfterFailure.body as ChatDetailBody
    ).messages.find(
      (message) =>
        message.role === 'ASSISTANT' &&
        message.steps.some((step) => step.id === 'call_image_3'),
    );
    expect(
      failedMessage?.steps.find((step) => step.id === 'call_image_3'),
    ).toMatchObject({
      status: 'error',
      error: { code: 'ai_provider_error' },
    });
    expect(
      (await getDocument(owner.token, project.slug, documentId)).content,
    ).toBe(updatedContent);
    expect(storage.objects.size).toBe(1);
  });

  it('accepts generated images above the 5 MB upload limit up to 20 MB', async () => {
    const owner = await createUser();
    const project = await createProject(owner.token, 'Большие изображения');
    const initial = await listDocuments(owner.token, project.slug);
    const description = section(initial, 'PROJECT_DESCRIPTION');
    const note = await createNote(
      owner.token,
      project.slug,
      description.systemKey!,
      'Портрет',
    );
    const chat = await createChat(owner.token, project.slug);

    provider.enqueue(
      toolCallChunks([
        {
          id: 'call_large_image',
          name: 'generate_image',
          args: {
            documentId: note.id,
            prompt: 'Большой детализированный портрет',
            alt: 'Портрет',
          },
        },
      ]),
      textChunks('Запрос ждёт подтверждения.'),
    );
    const firstSent = await sendMessage(owner.token, project.slug, chat.id, {
      content: 'Создай большой портрет',
    });
    const firstEnd = parseEvents(firstSent.body).find(
      (event): event is Extract<AiStreamEvent, { type: 'tool_end' }> =>
        event.type === 'tool_end' && event.step.name === 'generate_image',
    );
    const firstGenerationId = firstEnd?.step.result?.generationId as number;
    const largePng = Buffer.concat([
      GENERATED_PNG,
      Buffer.alloc(6 * 1024 * 1024 - GENERATED_PNG.length),
    ]);
    provider.imageResponse = { buffer: largePng, mimeType: 'image/png' };

    const approved = await request(app.getHttpServer())
      .post(
        `/api/projects/${project.slug}/ai/chats/${chat.id}/image-generations/${firstGenerationId}/approve`,
      )
      .set(auth(owner.token))
      .expect(200);
    const approvedBody = approved.body as ImageGenerationActionBody;
    expect(approvedBody.generation).toMatchObject({
      status: 'APPROVED',
      errorCode: null,
      imageId: expect.any(Number),
    });
    expect(
      approvedBody.message?.steps.find(
        (step) => step.id === 'call_large_image',
      ),
    ).toMatchObject({
      status: 'done',
      result: { imageId: approvedBody.generation.imageId },
    });
    const updatedContent = (
      await getDocument(owner.token, project.slug, note.id)
    ).content;
    expect(updatedContent).toBe(
      `![Портрет](/api/document-images/${approvedBody.generation.imageId})\n\n${note.content}`,
    );
    const storedImages = await prisma.client.orm.public.DocumentImage.where({
      documentId: note.id,
    }).all();
    expect(storedImages).toHaveLength(1);
    expect(storedImages[0]?.size).toBe(largePng.length);
    expect(storage.objects.get(storedImages[0]!.storageKey)?.body.length).toBe(
      largePng.length,
    );

    provider.enqueue(
      toolCallChunks([
        {
          id: 'call_huge_image',
          name: 'generate_image',
          args: {
            documentId: note.id,
            prompt: 'Слишком большое изображение',
            alt: 'Портрет',
          },
        },
      ]),
      textChunks('Запрос ждёт подтверждения.'),
    );
    const secondSent = await sendMessage(owner.token, project.slug, chat.id, {
      content: 'Создай ещё один портрет',
    });
    const secondEnd = parseEvents(secondSent.body).find(
      (event): event is Extract<AiStreamEvent, { type: 'tool_end' }> =>
        event.type === 'tool_end' && event.step.name === 'generate_image',
    );
    const secondGenerationId = secondEnd?.step.result?.generationId as number;
    provider.imageResponse = {
      buffer: Buffer.alloc(MAX_GENERATED_IMAGE_BYTES + 1),
      mimeType: 'image/png',
    };

    const tooLarge = await request(app.getHttpServer())
      .post(
        `/api/projects/${project.slug}/ai/chats/${chat.id}/image-generations/${secondGenerationId}/approve`,
      )
      .set(auth(owner.token))
      .expect(413);
    expectError(tooLarge.body, 413, 'document_image_too_large');
    expect(
      (await getDocument(owner.token, project.slug, note.id)).content,
    ).toBe(updatedContent);
    expect(storage.objects.size).toBe(1);
    const failedRow = await prisma.client.orm.public.AiImageGeneration.where({
      id: secondGenerationId,
    }).first();
    expect(failedRow).toMatchObject({
      status: 'FAILED',
      errorCode: 'document_image_too_large',
      imageId: null,
    });
  });
});
