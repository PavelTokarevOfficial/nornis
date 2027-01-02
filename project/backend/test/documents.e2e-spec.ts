import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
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

class InMemoryStorage {
  readonly objects = new Map<string, { buffer: Buffer; mimetype: string }>();
  readonly deletedKeys: string[] = [];

  async uploadObject(
    key: string,
    buffer: Buffer,
    mimetype: string,
  ): Promise<void> {
    this.objects.set(key, { buffer, mimetype });
  }

  async getObject(key: string): Promise<Buffer | null> {
    return this.objects.get(key)?.buffer ?? null;
  }

  async deleteObject(key: string): Promise<void> {
    this.deletedKeys.push(key);
    this.objects.delete(key);
  }
}

const PASSWORD = 'correct horse battery staple';
const PASSWORD_HASHER = new PasswordHasher({ logN: 10 });
const FIVE_MB = 5 * 1024 * 1024;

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

describe('Documents (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let passwordHash: string;
  let storage: InMemoryStorage;
  const createdUserIds: number[] = [];

  async function createUser(): Promise<TestUser> {
    const email = `documents-e2e-${randomUUID()}@example.com`;
    const nickname = `nick-${randomUUID().slice(0, 12)}`;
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
    data: { title: string; visibility?: 'PUBLIC' | 'PRIVATE' },
  ) {
    let req = request(app.getHttpServer())
      .post('/api/projects')
      .set(auth(token))
      .field('title', data.title);

    if (data.visibility) {
      req = req.field('visibility', data.visibility);
    }

    return (await req.expect(201)).body as {
      id: number;
      slug: string;
    };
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

  function systemSection(
    documents: DocumentSummaryBody[],
    systemKey: string,
  ): DocumentSummaryBody {
    const document = documents.find((entry) => entry.systemKey === systemKey);
    if (!document) {
      throw new Error(`Missing system section ${systemKey}`);
    }
    return document;
  }

  async function createDocument(
    token: string,
    slug: string,
    data: {
      title: string;
      parentId?: number;
      sectionKey?: string;
      type?: string;
      startDate?: string;
      endDate?: string;
    },
  ): Promise<DocumentDetailBody> {
    const response = await request(app.getHttpServer())
      .post(`/api/projects/${slug}/documents`)
      .set(auth(token))
      .send(data)
      .expect(201);
    return response.body as DocumentDetailBody;
  }

  async function allSections(projectId: number) {
    return prisma.client.orm.public.ProjectSection.where({ projectId }).all();
  }

  beforeAll(async () => {
    passwordHash = await PASSWORD_HASHER.hash(PASSWORD);
    storage = new InMemoryStorage();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PasswordHasher)
      .useValue(PASSWORD_HASHER)
      .overrideProvider(StorageService)
      .useValue(storage)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(() => {
    storage.objects.clear();
    storage.deletedKeys.length = 0;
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
    await app.close();
  });

  it('requires authentication', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/projects/some-project/documents')
      .expect(401);
    expectError(response.body, 401, 'missing_credentials');
  });

  it('exposes virtual built-in sections and manages documents inside them', async () => {
    const owner = await createUser();
    const project = await createProject(owner.token, {
      title: `Tree ${randomUUID().slice(0, 6)}`,
    });

    const initial = await listDocuments(owner.token, project.slug);
    expect(initial).toHaveLength(3);
    expect(initial.map((entry) => entry.id)).toEqual([-1, -2, -3]);
    expect(initial).toEqual([
      expect.objectContaining({
        id: -1,
        projectId: project.id,
        parentId: null,
        sectionKey: null,
        position: 0,
        type: 'SECTION',
        systemKey: 'PROJECT_DESCRIPTION',
        title: 'Описание проекта',
      }),
      expect.objectContaining({
        id: -2,
        projectId: project.id,
        parentId: null,
        sectionKey: null,
        position: 1,
        type: 'SECTION',
        systemKey: 'ENVIRONMENT',
        title: 'Окружение',
      }),
      expect.objectContaining({
        id: -3,
        projectId: project.id,
        parentId: null,
        sectionKey: null,
        position: 2,
        type: 'SECTION',
        systemKey: 'PLOT',
        title: 'Сюжет',
      }),
    ]);

    const storedDocuments = await prisma.client.orm.public.Document.where({
      projectId: project.id,
    }).all();
    expect(storedDocuments).toEqual([]);
    expect(await allSections(project.id)).toEqual([]);

    const description = systemSection(initial, 'PROJECT_DESCRIPTION');
    const environment = systemSection(initial, 'ENVIRONMENT');
    const plot = systemSection(initial, 'PLOT');

    const virtualDetail = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/documents/${description.id}`)
      .set(auth(owner.token))
      .expect(200);
    expect(virtualDetail.body).toMatchObject({
      id: -1,
      type: 'SECTION',
      systemKey: 'PROJECT_DESCRIPTION',
      content: '',
      parentId: null,
      sectionKey: null,
    });
    expect(await allSections(project.id)).toEqual([]);

    const noContentPatch = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/documents/${description.id}`)
      .set(auth(owner.token))
      .send({})
      .expect(200);
    expect(noContentPatch.body).toMatchObject({ id: -1, content: '' });
    expect(await allSections(project.id)).toEqual([]);

    const child = await createDocument(owner.token, project.slug, {
      title: '  Заметка  ',
      sectionKey: description.systemKey!,
      type: 'NOTE',
    });
    expect(child).toMatchObject({
      parentId: null,
      sectionKey: 'PROJECT_DESCRIPTION',
      position: 0,
      type: 'NOTE',
      systemKey: null,
      title: 'Заметка',
      content: '',
      startDate: null,
      endDate: null,
    });
    expect(child).not.toHaveProperty('icon');

    const timeline = await createDocument(owner.token, project.slug, {
      title: 'Вселенная',
      sectionKey: environment.systemKey!,
      type: 'TIMELINE',
    });
    expect(timeline).toMatchObject({
      parentId: null,
      sectionKey: 'ENVIRONMENT',
      position: 0,
      type: 'TIMELINE',
      systemKey: null,
    });

    const planet = await createDocument(owner.token, project.slug, {
      title: 'Татуин',
      parentId: timeline.id,
      type: 'PLANET',
    });
    expect(planet).toMatchObject({
      parentId: timeline.id,
      sectionKey: null,
      position: 0,
      type: 'PLANET',
    });

    const grandchild = await createDocument(owner.token, project.slug, {
      title: 'Владелец Татуина',
      parentId: planet.id,
    });
    expect(grandchild).toMatchObject({
      parentId: planet.id,
      sectionKey: null,
      position: 0,
      type: 'NOTE',
      systemKey: null,
      startDate: null,
      endDate: null,
    });

    const story = await createDocument(owner.token, project.slug, {
      title: 'Сюжетная линия',
      sectionKey: plot.systemKey!,
      type: 'STORY',
      startDate: '2026-01-01',
      endDate: '2026-01-10',
    });
    expect(story).toMatchObject({
      parentId: null,
      sectionKey: 'PLOT',
      position: 0,
      type: 'STORY',
      systemKey: null,
      startDate: '2026-01-01',
      endDate: '2026-01-10',
    });

    const rootCreate = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/documents`)
      .set(auth(owner.token))
      .send({ title: 'Root' })
      .expect(400);
    expectError(rootCreate.body, 400, 'document_parent_required');

    const bothTargets = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/documents`)
      .set(auth(owner.token))
      .send({
        title: 'Both',
        parentId: timeline.id,
        sectionKey: 'ENVIRONMENT',
      })
      .expect(400);
    expectError(bothTargets.body, 400, 'document_parent_invalid');

    const negativeParent = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/documents`)
      .set(auth(owner.token))
      .send({ title: 'Virtual parent', parentId: description.id })
      .expect(400);
    expectError(negativeParent.body, 400, 'validation_failed');

    const missingParent = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/documents`)
      .set(auth(owner.token))
      .send({ title: 'Orphan', parentId: 999999 })
      .expect(404);
    expectError(missingParent.body, 404, 'document_parent_not_found');

    const invalidSectionKey = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/documents`)
      .set(auth(owner.token))
      .send({ title: 'Bad section', sectionKey: 'UNKNOWN' })
      .expect(400);
    expectError(invalidSectionKey.body, 400, 'validation_failed');

    const list = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/documents`)
      .set(auth(owner.token))
      .expect(200);
    const listBody = list.body as DocumentSummaryBody[];
    expect(listBody).toHaveLength(8);
    expect(listBody.map((entry) => entry.id)).toEqual(
      expect.arrayContaining([
        description.id,
        environment.id,
        plot.id,
        child.id,
        timeline.id,
        planet.id,
        grandchild.id,
        story.id,
      ]),
    );
    expect(
      listBody.find((entry) => entry.id === description.id),
    ).not.toHaveProperty('content');
    expect(listBody.find((entry) => entry.id === child.id)).toMatchObject({
      parentId: null,
      sectionKey: 'PROJECT_DESCRIPTION',
    });

    const updated = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/documents/${child.id}`)
      .set(auth(owner.token))
      .send({
        title: 'Заметка (пустыня)',
        content: '# Татуин\n\nПустынная планета.',
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      id: child.id,
      title: 'Заметка (пустыня)',
      content: '# Татуин\n\nПустынная планета.',
    });

    const detail = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/documents/${child.id}`)
      .set(auth(owner.token))
      .expect(200);
    expect(detail.body).toMatchObject({
      id: child.id,
      content: '# Татуин\n\nПустынная планета.',
    });

    const systemContent = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/documents/${description.id}`)
      .set(auth(owner.token))
      .send({ content: 'Описание мира' })
      .expect(200);
    expect(systemContent.body).toMatchObject({
      id: description.id,
      systemKey: 'PROJECT_DESCRIPTION',
      content: 'Описание мира',
    });
    expect(await allSections(project.id)).toEqual([
      expect.objectContaining({
        projectId: project.id,
        key: 'PROJECT_DESCRIPTION',
        content: 'Описание мира',
      }),
    ]);

    const clearedContent = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/documents/${description.id}`)
      .set(auth(owner.token))
      .send({ content: '' })
      .expect(200);
    expect(clearedContent.body).toMatchObject({
      id: description.id,
      content: '',
    });
    expect(await allSections(project.id)).toEqual([]);

    for (const body of [
      { title: 'Новое имя' },
      { type: 'NOTE' },
      { startDate: '2026-01-01' },
      { endDate: '2026-01-01' },
      { content: 'ok', title: 'Новое имя' },
    ]) {
      const protectedUpdate = await request(app.getHttpServer())
        .patch(`/api/projects/${project.slug}/documents/${description.id}`)
        .set(auth(owner.token))
        .send(body)
        .expect(403);
      expectError(protectedUpdate.body, 403, 'document_system_protected');
    }

    for (const virtualSectionId of [description.id, environment.id, plot.id]) {
      const protectedDelete = await request(app.getHttpServer())
        .delete(
          `/api/projects/${project.slug}/documents/${virtualSectionId}`,
        )
        .set(auth(owner.token))
        .expect(403);
      expectError(protectedDelete.body, 403, 'document_system_protected');

      const protectedMove = await request(app.getHttpServer())
        .patch(
          `/api/projects/${project.slug}/documents/${virtualSectionId}/move`,
        )
        .set(auth(owner.token))
        .send({ sectionKey: 'ENVIRONMENT', position: 0 })
        .expect(403);
      expectError(protectedMove.body, 403, 'document_system_protected');
    }

    const invalidTitle = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/documents`)
      .set(auth(owner.token))
      .send({ title: '   ', sectionKey: 'PROJECT_DESCRIPTION' })
      .expect(400);
    expectError(invalidTitle.body, 400, 'validation_failed');

    const invalidType = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/documents`)
      .set(auth(owner.token))
      .send({
        title: 'Bad type',
        type: 'ALIEN',
        sectionKey: 'PROJECT_DESCRIPTION',
      })
      .expect(400);
    expectError(invalidType.body, 400, 'validation_failed');

    const extraField = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/documents`)
      .set(auth(owner.token))
      .send({
        title: 'Extra',
        sectionKey: 'PROJECT_DESCRIPTION',
        unknown: true,
      })
      .expect(400);
    expectError(extraField.body, 400, 'validation_failed');

    const removedIconField = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/documents`)
      .set(auth(owner.token))
      .send({
        title: 'Icon',
        sectionKey: 'PROJECT_DESCRIPTION',
        icon: '📝',
      })
      .expect(400);
    expectError(removedIconField.body, 400, 'validation_failed');

    await request(app.getHttpServer())
      .delete(`/api/projects/${project.slug}/documents/${timeline.id}`)
      .set(auth(owner.token))
      .expect(204);

    const afterDelete = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/documents`)
      .set(auth(owner.token))
      .expect(200);
    const afterDeleteIds = (afterDelete.body as DocumentSummaryBody[]).map(
      (entry) => entry.id,
    );
    expect(afterDeleteIds).toHaveLength(5);
    expect(afterDeleteIds).toEqual(
      expect.arrayContaining([
        description.id,
        environment.id,
        plot.id,
        child.id,
        story.id,
      ]),
    );
    expect(afterDeleteIds).not.toEqual(
      expect.arrayContaining([timeline.id, planet.id, grandchild.id]),
    );

    for (const deletedId of [timeline.id, planet.id, grandchild.id]) {
      await request(app.getHttpServer())
        .get(`/api/projects/${project.slug}/documents/${deletedId}`)
        .set(auth(owner.token))
        .expect(404);
    }
  });

  it('allows any selectable type under any parent or section and validates dates', async () => {
    const owner = await createUser();
    const project = await createProject(owner.token, {
      title: `Types ${randomUUID().slice(0, 6)}`,
    });

    const postDocument = (data: Record<string, unknown>) =>
      request(app.getHttpServer())
        .post(`/api/projects/${project.slug}/documents`)
        .set(auth(owner.token))
        .send(data);
    const patchDocument = (id: number, data: Record<string, unknown>) =>
      request(app.getHttpServer())
        .patch(`/api/projects/${project.slug}/documents/${id}`)
        .set(auth(owner.token))
        .send(data);

    for (const sectionKey of [
      'PROJECT_DESCRIPTION',
      'ENVIRONMENT',
      'PLOT',
    ]) {
      const response = await postDocument({
        title: 'Hidden section',
        sectionKey,
        type: 'SECTION',
      }).expect(400);
      expectError(response.body, 400, 'document_type_not_allowed');
    }

    for (const type of [
      'PLANET',
      'TIMELINE',
      'STORY',
      'EVENT',
      'CHARACTER',
      'ITEM',
      'LOCATION',
      'RACE',
      'FACTION',
      'NOTE',
    ]) {
      const created = await createDocument(owner.token, project.slug, {
        title: `${type} in description`,
        sectionKey: 'PROJECT_DESCRIPTION',
        type,
        ...(type === 'STORY' || type === 'EVENT'
          ? { startDate: '2026-01-01', endDate: '2026-01-02' }
          : {}),
      });
      expect(created).toMatchObject({
        type,
        sectionKey: 'PROJECT_DESCRIPTION',
        parentId: null,
      });
    }

    const descriptionNote = await createDocument(owner.token, project.slug, {
      title: 'Описание заметки',
      sectionKey: 'PROJECT_DESCRIPTION',
    });
    expect(descriptionNote).toMatchObject({
      type: 'NOTE',
      startDate: null,
      endDate: null,
    });

    for (const type of ['STORY', 'PLANET', 'TIMELINE', 'CHARACTER']) {
      const created = await createDocument(owner.token, project.slug, {
        title: `Child ${type}`,
        parentId: descriptionNote.id,
        type,
        ...(type === 'STORY'
          ? { startDate: '2026-02-01', endDate: '2026-02-02' }
          : {}),
      });
      expect(created.type).toBe(type);
    }

    const nestedSectionType = await postDocument({
      title: 'Nested section',
      parentId: descriptionNote.id,
      type: 'SECTION',
    }).expect(400);
    expectError(nestedSectionType.body, 400, 'document_type_not_allowed');

    const noteWithDates = await postDocument({
      title: 'Note with dates',
      sectionKey: 'PROJECT_DESCRIPTION',
      type: 'NOTE',
      startDate: '2026-01-01',
      endDate: '2026-01-02',
    }).expect(400);
    expectError(noteWithDates.body, 400, 'document_dates_invalid');

    const storyMissingDates = await postDocument({
      title: 'Без дат',
      sectionKey: 'PLOT',
      type: 'STORY',
    }).expect(400);
    expectError(storyMissingDates.body, 400, 'document_dates_invalid');
    const eventMissingEnd = await postDocument({
      title: 'Без конца',
      sectionKey: 'PLOT',
      type: 'EVENT',
      startDate: '2026-01-01',
    }).expect(400);
    expectError(eventMissingEnd.body, 400, 'document_dates_invalid');
    const invalidCalendarDate = await postDocument({
      title: 'Неверный календарь',
      sectionKey: 'PLOT',
      type: 'EVENT',
      startDate: '2026-02-30',
      endDate: '2026-03-01',
    }).expect(400);
    expectError(invalidCalendarDate.body, 400, 'document_dates_invalid');
    const reversedDates = await postDocument({
      title: 'Наоборот',
      sectionKey: 'PLOT',
      type: 'STORY',
      startDate: '2026-02-02',
      endDate: '2026-02-01',
    }).expect(400);
    expectError(reversedDates.body, 400, 'document_dates_invalid');
    const malformedDate = await postDocument({
      title: 'Формат',
      sectionKey: 'PLOT',
      type: 'EVENT',
      startDate: '2026-1-1',
      endDate: '2026-01-02',
    }).expect(400);
    expectError(malformedDate.body, 400, 'validation_failed');

    const story = await createDocument(owner.token, project.slug, {
      title: 'История',
      sectionKey: 'PLOT',
      type: 'STORY',
      startDate: '2026-01-10',
      endDate: '2026-01-20',
    });
    expect(story).toMatchObject({
      type: 'STORY',
      startDate: '2026-01-10',
      endDate: '2026-01-20',
    });

    const storyWithChildren = await createDocument(owner.token, project.slug, {
      title: 'История с событиями',
      sectionKey: 'PLOT',
      type: 'STORY',
      startDate: '2026-01-01',
      endDate: '2026-01-30',
    });
    const eventInsideStory = await createDocument(owner.token, project.slug, {
      title: 'Событие внутри истории',
      parentId: storyWithChildren.id,
      type: 'EVENT',
      startDate: '2026-01-05',
      endDate: '2026-01-06',
    });
    const noteInsideStory = await createDocument(owner.token, project.slug, {
      title: 'Заметка внутри истории',
      parentId: storyWithChildren.id,
    });
    for (const type of ['STORY', 'TIMELINE', 'PLANET', 'SECTION']) {
      const data = {
        title: `Child ${type}`,
        parentId: storyWithChildren.id,
        type,
        ...(type === 'STORY'
          ? { startDate: '2026-01-01', endDate: '2026-01-02' }
          : {}),
      };
      if (type === 'SECTION') {
        const response = await postDocument(data).expect(400);
        expectError(response.body, 400, 'document_type_not_allowed');
      } else {
        const created = await postDocument(data).expect(201);
        expect((created.body as DocumentDetailBody).type).toBe(type);
      }
    }

    const titleOnlyUpdate = await patchDocument(story.id, {
      title: 'История (обновлено)',
    }).expect(200);
    expect(titleOnlyUpdate.body).toMatchObject({
      title: 'История (обновлено)',
      startDate: '2026-01-10',
      endDate: '2026-01-20',
    });
    const datesUpdate = await patchDocument(story.id, {
      startDate: '2026-01-11',
      endDate: '2026-01-21',
    }).expect(200);
    expect(datesUpdate.body).toMatchObject({
      startDate: '2026-01-11',
      endDate: '2026-01-21',
    });
    const invalidRangeUpdate = await patchDocument(story.id, {
      endDate: '2026-01-10',
    }).expect(400);
    expectError(invalidRangeUpdate.body, 400, 'document_dates_invalid');

    const storyToNote = await patchDocument(story.id, { type: 'NOTE' }).expect(
      200,
    );
    expect(storyToNote.body).toMatchObject({
      type: 'NOTE',
      startDate: null,
      endDate: null,
    });
    const noteToStoryMissingDates = await patchDocument(story.id, {
      type: 'STORY',
    }).expect(400);
    expectError(
      noteToStoryMissingDates.body,
      400,
      'document_dates_invalid',
    );
    const noteToStory = await patchDocument(story.id, {
      type: 'STORY',
      startDate: '2026-03-01',
      endDate: '2026-03-10',
    }).expect(200);
    expect(noteToStory.body).toMatchObject({
      type: 'STORY',
      startDate: '2026-03-01',
      endDate: '2026-03-10',
    });

    const storyOutsidePlot = await patchDocument(descriptionNote.id, {
      type: 'STORY',
      startDate: '2026-03-01',
      endDate: '2026-03-10',
    }).expect(200);
    expect(storyOutsidePlot.body).toMatchObject({
      type: 'STORY',
      startDate: '2026-03-01',
      endDate: '2026-03-10',
    });
    const sectionTypeChange = await patchDocument(descriptionNote.id, {
      type: 'SECTION',
    }).expect(400);
    expectError(sectionTypeChange.body, 400, 'document_type_not_allowed');

    const parentToAnotherType = await patchDocument(descriptionNote.id, {
      type: 'NOTE',
    }).expect(200);
    expect(parentToAnotherType.body).toMatchObject({
      type: 'NOTE',
      startDate: null,
      endDate: null,
    });
    const childTypeChange = await patchDocument(eventInsideStory.id, {
      type: 'PLANET',
    }).expect(200);
    expect(childTypeChange.body).toMatchObject({
      type: 'PLANET',
      startDate: null,
      endDate: null,
    });
    const childToStory = await patchDocument(noteInsideStory.id, {
      type: 'STORY',
      startDate: '2026-04-01',
      endDate: '2026-04-10',
    }).expect(200);
    expect(childToStory.body).toMatchObject({
      type: 'STORY',
      parentId: storyWithChildren.id,
    });

    const ruleType = await postDocument({
      title: 'Удалённый тип',
      sectionKey: 'PROJECT_DESCRIPTION',
      type: 'RULE',
    }).expect(400);
    expectError(ruleType.body, 400, 'validation_failed');

    const listed = await listDocuments(owner.token, project.slug);
    expect(listed.find((entry) => entry.id === story.id)).toMatchObject({
      type: 'STORY',
      startDate: '2026-03-01',
      endDate: '2026-03-10',
    });
    expect(listed.find((entry) => entry.id === noteInsideStory.id)).toMatchObject(
      {
        type: 'STORY',
        parentId: storyWithChildren.id,
      },
    );
  });

  it('moves and reorders documents across documents and sections', async () => {
    const owner = await createUser();
    const reader = await createUser();
    const project = await createProject(owner.token, {
      title: `Moves ${randomUUID().slice(0, 6)}`,
    });
    await addMember(owner.token, project.slug, reader.nickname, 'READ');

    const initial = await listDocuments(owner.token, project.slug);
    const description = systemSection(initial, 'PROJECT_DESCRIPTION');

    const noteA = await createDocument(owner.token, project.slug, {
      title: 'Заметка A',
      sectionKey: 'ENVIRONMENT',
    });
    const noteB = await createDocument(owner.token, project.slug, {
      title: 'Заметка B',
      sectionKey: 'ENVIRONMENT',
    });
    const noteC = await createDocument(owner.token, project.slug, {
      title: 'Заметка C',
      sectionKey: 'ENVIRONMENT',
    });
    const timeline = await createDocument(owner.token, project.slug, {
      title: 'Таймлайн',
      sectionKey: 'ENVIRONMENT',
      type: 'TIMELINE',
    });
    const secondTimeline = await createDocument(owner.token, project.slug, {
      title: 'Второй таймлайн',
      sectionKey: 'ENVIRONMENT',
      type: 'TIMELINE',
    });
    const planet = await createDocument(owner.token, project.slug, {
      title: 'Планета',
      parentId: timeline.id,
      type: 'PLANET',
    });
    const planetNote = await createDocument(owner.token, project.slug, {
      title: 'Заметка о планете',
      parentId: planet.id,
    });
    const descriptionNote = await createDocument(owner.token, project.slug, {
      title: 'Заметка описания',
      sectionKey: 'PROJECT_DESCRIPTION',
    });
    const laterStory = await createDocument(owner.token, project.slug, {
      title: 'Поздняя история',
      sectionKey: 'PLOT',
      type: 'STORY',
      startDate: '2026-02-01',
      endDate: '2026-02-10',
    });
    const earlierStory = await createDocument(owner.token, project.slug, {
      title: 'Ранняя история',
      sectionKey: 'PLOT',
      type: 'STORY',
      startDate: '2026-01-01',
      endDate: '2026-01-10',
    });
    const plotNote = await createDocument(owner.token, project.slug, {
      title: 'Заметка сюжета',
      sectionKey: 'PLOT',
    });
    const event = await createDocument(owner.token, project.slug, {
      title: 'Событие',
      sectionKey: 'PLOT',
      type: 'EVENT',
      startDate: '2026-01-05',
      endDate: '2026-01-06',
    });

    const move = (documentId: number, body: Record<string, unknown>) =>
      request(app.getHttpServer())
        .patch(`/api/projects/${project.slug}/documents/${documentId}/move`)
        .set(auth(owner.token))
        .send(body);

    const childrenOfSection = (
      documents: DocumentSummaryBody[],
      sectionKey: string,
    ): DocumentSummaryBody[] =>
      documents
        .filter(
          (document) =>
            document.parentId === null && document.sectionKey === sectionKey,
        )
        .sort(
          (left, right) =>
            left.position - right.position || left.id - right.id,
        );

    const childrenOf = (
      documents: DocumentSummaryBody[],
      parentId: number,
    ): DocumentSummaryBody[] =>
      documents
        .filter((document) => document.parentId === parentId)
        .sort(
          (left, right) =>
            left.position - right.position || left.id - right.id,
        );

    const reordered = await move(noteC.id, {
      sectionKey: 'ENVIRONMENT',
      position: 0,
    }).expect(200);
    expect(
      childrenOfSection(
        reordered.body as DocumentSummaryBody[],
        'ENVIRONMENT',
      ).map((document) => [document.id, document.position]),
    ).toEqual([
      [noteC.id, 0],
      [noteA.id, 1],
      [noteB.id, 2],
      [timeline.id, 3],
      [secondTimeline.id, 4],
    ]);

    const reorderedAgain = await move(noteA.id, {
      sectionKey: 'ENVIRONMENT',
      position: 2,
    }).expect(200);
    expect(
      childrenOfSection(
        reorderedAgain.body as DocumentSummaryBody[],
        'ENVIRONMENT',
      ).map((document) => [document.id, document.position]),
    ).toEqual([
      [noteC.id, 0],
      [noteB.id, 1],
      [noteA.id, 2],
      [timeline.id, 3],
      [secondTimeline.id, 4],
    ]);

    const reparented = await move(planet.id, {
      parentId: secondTimeline.id,
      position: 99,
    }).expect(200);
    const reparentedBody = reparented.body as DocumentSummaryBody[];
    expect(
      reparentedBody.find((document) => document.id === planet.id),
    ).toMatchObject({
      parentId: secondTimeline.id,
      sectionKey: null,
      position: 0,
    });
    expect(childrenOf(reparentedBody, timeline.id)).toEqual([]);
    expect(
      childrenOf(reparentedBody, planet.id).map((document) => document.id),
    ).toEqual([planetNote.id]);

    const movedIntoNewParent = await move(descriptionNote.id, {
      parentId: secondTimeline.id,
      position: 0,
    }).expect(200);
    const movedIntoNewParentBody =
      movedIntoNewParent.body as DocumentSummaryBody[];
    expect(
      childrenOfSection(movedIntoNewParentBody, 'PROJECT_DESCRIPTION'),
    ).toEqual([]);
    expect(
      childrenOf(movedIntoNewParentBody, secondTimeline.id).map(
        (document) => [document.id, document.position],
      ),
    ).toEqual([
      [descriptionNote.id, 0],
      [planet.id, 1],
    ]);
    expect(
      movedIntoNewParentBody.find(
        (document) => document.id === descriptionNote.id,
      )?.sectionKey,
    ).toBeNull();

    const movedToSection = await move(descriptionNote.id, {
      sectionKey: 'PROJECT_DESCRIPTION',
      position: 0,
    }).expect(200);
    expect(
      (movedToSection.body as DocumentSummaryBody[]).find(
        (document) => document.id === descriptionNote.id,
      ),
    ).toMatchObject({
      parentId: null,
      sectionKey: 'PROJECT_DESCRIPTION',
      position: 0,
    });

    const plotReordered = await move(plotNote.id, {
      sectionKey: 'PLOT',
      position: 0,
    }).expect(200);
    const plotReorderedBody = plotReordered.body as DocumentSummaryBody[];
    expect(
      childrenOfSection(plotReorderedBody, 'PLOT').map((document) => [
        document.id,
        document.position,
        document.type,
      ]),
    ).toEqual([
      [plotNote.id, 0, 'NOTE'],
      [laterStory.id, 1, 'STORY'],
      [earlierStory.id, 2, 'STORY'],
      [event.id, 3, 'EVENT'],
    ]);

    const eventMovedIntoStory = await move(event.id, {
      parentId: earlierStory.id,
      position: 0,
    }).expect(200);
    const eventMovedBody = eventMovedIntoStory.body as DocumentSummaryBody[];
    expect(
      eventMovedBody.find((document) => document.id === event.id),
    ).toMatchObject({
      parentId: earlierStory.id,
      sectionKey: null,
      position: 0,
      startDate: '2026-01-05',
      endDate: '2026-01-06',
    });
    expect(
      childrenOfSection(eventMovedBody, 'PLOT').map(
        (document) => document.position,
      ),
    ).toEqual([0, 1, 2]);

    const movedAcrossSections = await move(planet.id, {
      sectionKey: 'PLOT',
      position: 1,
    }).expect(200);
    expect(
      (movedAcrossSections.body as DocumentSummaryBody[]).find(
        (document) => document.id === planet.id,
      ),
    ).toMatchObject({
      parentId: null,
      sectionKey: 'PLOT',
      position: 1,
      type: 'PLANET',
    });

    const protectedMove = await move(description.id, {
      sectionKey: 'ENVIRONMENT',
      position: 0,
    }).expect(403);
    expectError(protectedMove.body, 403, 'document_system_protected');

    const missingParent = await move(noteA.id, {
      parentId: 999999,
      position: 0,
    }).expect(404);
    expectError(missingParent.body, 404, 'document_parent_not_found');

    const otherOwner = await createUser();
    const otherProject = await createProject(otherOwner.token, {
      title: `Other moves ${randomUUID().slice(0, 4)}`,
    });
    const otherDescription = systemSection(
      await listDocuments(otherOwner.token, otherProject.slug),
      'PROJECT_DESCRIPTION',
    );
    const otherDocument = await createDocument(otherOwner.token, otherProject.slug, {
      title: 'Чужой документ',
      sectionKey: otherDescription.systemKey!,
    });
    const foreignParent = await move(noteA.id, {
      parentId: otherDocument.id,
      position: 0,
    }).expect(404);
    expectError(foreignParent.body, 404, 'document_parent_not_found');

    const selfMove = await move(secondTimeline.id, {
      parentId: secondTimeline.id,
      position: 0,
    }).expect(400);
    expectError(selfMove.body, 400, 'document_move_invalid');

    const descendantMove = await move(planet.id, {
      parentId: planetNote.id,
      position: 0,
    }).expect(400);
    expectError(descendantMove.body, 400, 'document_move_invalid');

    const bothTargets = await move(noteA.id, {
      parentId: timeline.id,
      sectionKey: 'ENVIRONMENT',
      position: 0,
    }).expect(400);
    expectError(bothTargets.body, 400, 'document_parent_invalid');

    const noTarget = await move(noteA.id, { position: 0 }).expect(400);
    expectError(noTarget.body, 400, 'document_parent_required');

    for (const body of [
      { sectionKey: 'ENVIRONMENT', position: -1 },
      { sectionKey: 'ENVIRONMENT' },
      { sectionKey: 'UNKNOWN', position: 0 },
      { parentId: timeline.id, position: 0, unknown: true },
      { parentId: -1, position: 0 },
    ]) {
      const invalid = await move(noteA.id, body).expect(400);
      expectError(invalid.body, 400, 'validation_failed');
    }

    const readerMove = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/documents/${noteA.id}/move`)
      .set(auth(reader.token))
      .send({ sectionKey: 'ENVIRONMENT', position: 0 })
      .expect(403);
    expectError(readerMove.body, 403, 'edit_forbidden');
  });

  it('enforces read and edit permissions on documents and virtual sections', async () => {
    const owner = await createUser();
    const reader = await createUser();
    const editor = await createUser();
    const outsider = await createUser();

    const privateProject = await createProject(owner.token, {
      title: `Private docs ${randomUUID().slice(0, 4)}`,
      visibility: 'PRIVATE',
    });
    await addMember(owner.token, privateProject.slug, reader.nickname, 'READ');
    await addMember(owner.token, privateProject.slug, editor.nickname, 'EDIT');

    const privateDocs = await listDocuments(owner.token, privateProject.slug);
    const privateDescription = systemSection(
      privateDocs,
      'PROJECT_DESCRIPTION',
    );
    const document = await createDocument(owner.token, privateProject.slug, {
      title: 'Секрет',
      sectionKey: privateDescription.systemKey!,
    });

    for (const method of ['get', 'post', 'patch', 'delete'] as const) {
      const basePath = `/api/projects/${privateProject.slug}/documents`;
      const req =
        method === 'get'
          ? request(app.getHttpServer()).get(`${basePath}/${document.id}`)
          : method === 'post'
            ? request(app.getHttpServer()).post(basePath)
            : method === 'patch'
              ? request(app.getHttpServer()).patch(
                  `${basePath}/${document.id}`,
                )
              : request(app.getHttpServer()).delete(
                  `${basePath}/${document.id}`,
                );
      const response = await req.set(auth(outsider.token)).send(
        method === 'get' || method === 'delete'
          ? undefined
          : method === 'post'
            ? { title: 'Hack', sectionKey: 'PROJECT_DESCRIPTION' }
            : { title: 'Hack' },
      );
      expect(response.status).toBe(404);
      expectError(response.body, 404, 'project_not_found');
    }

    await request(app.getHttpServer())
      .get(`/api/projects/${privateProject.slug}/documents`)
      .set(auth(reader.token))
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/projects/${privateProject.slug}/documents/${document.id}`)
      .set(auth(reader.token))
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/projects/${privateProject.slug}/documents/${privateDescription.id}`)
      .set(auth(reader.token))
      .expect(200);

    const readerCreate = await request(app.getHttpServer())
      .post(`/api/projects/${privateProject.slug}/documents`)
      .set(auth(reader.token))
      .send({ title: 'Forbidden', sectionKey: 'PROJECT_DESCRIPTION' })
      .expect(403);
    expectError(readerCreate.body, 403, 'edit_forbidden');

    const readerUpdate = await request(app.getHttpServer())
      .patch(`/api/projects/${privateProject.slug}/documents/${document.id}`)
      .set(auth(reader.token))
      .send({ content: 'Forbidden' })
      .expect(403);
    expectError(readerUpdate.body, 403, 'edit_forbidden');

    const readerSectionUpdate = await request(app.getHttpServer())
      .patch(
        `/api/projects/${privateProject.slug}/documents/${privateDescription.id}`,
      )
      .set(auth(reader.token))
      .send({ content: 'Forbidden' })
      .expect(403);
    expectError(readerSectionUpdate.body, 403, 'edit_forbidden');

    const readerDelete = await request(app.getHttpServer())
      .delete(`/api/projects/${privateProject.slug}/documents/${document.id}`)
      .set(auth(reader.token))
      .expect(403);
    expectError(readerDelete.body, 403, 'edit_forbidden');

    const createdByEditor = await createDocument(
      editor.token,
      privateProject.slug,
      { title: 'Редактор', sectionKey: privateDescription.systemKey! },
    );
    const updatedByEditor = await request(app.getHttpServer())
      .patch(
        `/api/projects/${privateProject.slug}/documents/${createdByEditor.id}`,
      )
      .set(auth(editor.token))
      .send({ content: 'Обновлено редактором' })
      .expect(200);
    expect(updatedByEditor.body).toMatchObject({
      content: 'Обновлено редактором',
      type: 'NOTE',
    });
    const sectionByEditor = await request(app.getHttpServer())
      .patch(
        `/api/projects/${privateProject.slug}/documents/${privateDescription.id}`,
      )
      .set(auth(editor.token))
      .send({ content: 'Описание редактором' })
      .expect(200);
    expect(sectionByEditor.body).toMatchObject({
      id: privateDescription.id,
      content: 'Описание редактором',
    });
    await request(app.getHttpServer())
      .delete(
        `/api/projects/${privateProject.slug}/documents/${createdByEditor.id}`,
      )
      .set(auth(editor.token))
      .expect(204);

    const publicProject = await createProject(owner.token, {
      title: `Public docs ${randomUUID().slice(0, 4)}`,
    });
    const publicDocs = await listDocuments(owner.token, publicProject.slug);
    const publicDescription = systemSection(publicDocs, 'PROJECT_DESCRIPTION');
    const publicDocument = await createDocument(
      owner.token,
      publicProject.slug,
      {
        title: 'Открытый документ',
        sectionKey: publicDescription.systemKey!,
      },
    );
    await request(app.getHttpServer())
      .get(`/api/projects/${publicProject.slug}/documents`)
      .set(auth(outsider.token))
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/projects/${publicProject.slug}/documents/${publicDocument.id}`)
      .set(auth(outsider.token))
      .expect(200);
    const publicEdit = await request(app.getHttpServer())
      .patch(
        `/api/projects/${publicProject.slug}/documents/${publicDocument.id}`,
      )
      .set(auth(outsider.token))
      .send({ content: 'No' })
      .expect(403);
    expectError(publicEdit.body, 403, 'edit_forbidden');
    const publicSectionEdit = await request(app.getHttpServer())
      .patch(
        `/api/projects/${publicProject.slug}/documents/${publicDescription.id}`,
      )
      .set(auth(outsider.token))
      .send({ content: 'No' })
      .expect(403);
    expectError(publicSectionEdit.body, 403, 'edit_forbidden');
    const publicMove = await request(app.getHttpServer())
      .patch(
        `/api/projects/${publicProject.slug}/documents/${publicDocument.id}/move`,
      )
      .set(auth(outsider.token))
      .send({ sectionKey: 'PROJECT_DESCRIPTION', position: 0 })
      .expect(403);
    expectError(publicMove.body, 403, 'edit_forbidden');
  });

  it('uploads, serves, protects and deletes document and section images', async () => {
    const owner = await createUser();
    const reader = await createUser();
    const outsider = await createUser();
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    const gif = Buffer.from('GIF89a');

    const project = await createProject(owner.token, {
      title: `Images ${randomUUID().slice(0, 4)}`,
      visibility: 'PRIVATE',
    });
    await addMember(owner.token, project.slug, reader.nickname, 'READ');
    const docs = await listDocuments(owner.token, project.slug);
    const environment = systemSection(docs, 'ENVIRONMENT');
    const document = await createDocument(owner.token, project.slug, {
      title: 'С изображениями',
      sectionKey: environment.systemKey!,
      type: 'TIMELINE',
    });
    const child = await createDocument(owner.token, project.slug, {
      title: 'Дочерний',
      parentId: document.id,
      type: 'PLANET',
    });

    const uploaded = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/document-images`)
      .set(auth(owner.token))
      .field('documentId', String(document.id))
      .attach('file', png, {
        filename: 'map.png',
        contentType: 'image/png',
      })
      .expect(201);
    const image = uploaded.body as {
      id: number;
      url: string;
      mimeType: string;
      size: number;
    };
    expect(image).toMatchObject({
      url: `/api/document-images/${image.id}`,
      mimeType: 'image/png',
      size: png.length,
    });
    const storageKeys = [...storage.objects.keys()];
    expect(storageKeys).toHaveLength(1);
    expect(storageKeys[0]).toMatch(
      new RegExp(`^projects/${project.id}/documents/.+\\.png$`),
    );
    expect(storage.objects.get(storageKeys[0])).toEqual({
      buffer: png,
      mimetype: 'image/png',
    });

    const served = await request(app.getHttpServer())
      .get(`/api/document-images/${image.id}`)
      .set(auth(owner.token))
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(served.headers['content-type']).toContain('image/png');
    expect(served.headers['cache-control']).toContain('private');
    expect(served.body).toEqual(png);

    await request(app.getHttpServer())
      .get(`/api/document-images/${image.id}`)
      .set(auth(reader.token))
      .expect(200);

    const hidden = await request(app.getHttpServer())
      .get(`/api/document-images/${image.id}`)
      .set(auth(outsider.token))
      .expect(404);
    expectError(hidden.body, 404, 'document_image_not_found');

    const readerUpload = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/document-images`)
      .set(auth(reader.token))
      .field('documentId', String(document.id))
      .attach('file', png, {
        filename: 'reader.png',
        contentType: 'image/png',
      })
      .expect(403);
    expectError(readerUpload.body, 403, 'edit_forbidden');

    const readerSectionUpload = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/document-images`)
      .set(auth(reader.token))
      .field('documentId', String(environment.id))
      .attach('file', png, {
        filename: 'reader.png',
        contentType: 'image/png',
      })
      .expect(403);
    expectError(readerSectionUpload.body, 403, 'edit_forbidden');

    const invalidType = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/document-images`)
      .set(auth(owner.token))
      .field('documentId', String(document.id))
      .attach('file', Buffer.from('hello'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      })
      .expect(400);
    expectError(invalidType.body, 400, 'invalid_document_image_type');

    const tooLarge = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/document-images`)
      .set(auth(owner.token))
      .field('documentId', String(document.id))
      .attach('file', Buffer.alloc(FIVE_MB + 1), {
        filename: 'large.png',
        contentType: 'image/png',
      })
      .expect(413);
    expect(tooLarge.body).toMatchObject({
      statusCode: 413,
      errorCode: 'payload_too_large',
    });

    const missingDocument = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/document-images`)
      .set(auth(owner.token))
      .field('documentId', '999999')
      .attach('file', png, {
        filename: 'missing.png',
        contentType: 'image/png',
      })
      .expect(404);
    expectError(missingDocument.body, 404, 'document_not_found');

    const missingSection = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/document-images`)
      .set(auth(owner.token))
      .field('documentId', '-999')
      .attach('file', png, {
        filename: 'missing-section.png',
        contentType: 'image/png',
      })
      .expect(404);
    expectError(missingSection.body, 404, 'document_not_found');

    const zeroTarget = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/document-images`)
      .set(auth(owner.token))
      .field('documentId', '0')
      .attach('file', png, {
        filename: 'zero.png',
        contentType: 'image/png',
      })
      .expect(400);
    expectError(zeroTarget.body, 400, 'validation_failed');

    const missingImage = await request(app.getHttpServer())
      .get('/api/document-images/999999')
      .set(auth(owner.token))
      .expect(404);
    expectError(missingImage.body, 404, 'document_image_not_found');

    const sectionUpload = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/document-images`)
      .set(auth(owner.token))
      .field('documentId', String(environment.id))
      .attach('file', png, {
        filename: 'environment.png',
        contentType: 'image/png',
      })
      .expect(201);
    const sectionImage = sectionUpload.body as { id: number; url: string };
    expect(sectionImage.url).toBe(`/api/document-images/${sectionImage.id}`);
    expect(await allSections(project.id)).toEqual([
      expect.objectContaining({
        projectId: project.id,
        key: 'ENVIRONMENT',
        content: '',
      }),
    ]);
    const storedDocuments = await prisma.client.orm.public.Document.where({
      projectId: project.id,
    }).all();
    expect(storedDocuments.some((entry) => entry.type === 'SECTION')).toBe(
      false,
    );
    const storedSectionImages = await prisma.client.orm.public.DocumentImage
      .where({ projectId: project.id })
      .all();
    expect(
      storedSectionImages.find((entry) => entry.id === sectionImage.id),
    ).toMatchObject({
      documentId: null,
      sectionId: expect.any(Number),
    });

    await request(app.getHttpServer())
      .get(`/api/document-images/${sectionImage.id}`)
      .set(auth(owner.token))
      .expect(200);

    const sectionCleared = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/documents/${environment.id}`)
      .set(auth(owner.token))
      .send({ content: '' })
      .expect(200);
    expect(sectionCleared.body).toMatchObject({
      id: environment.id,
      content: '',
    });
    expect(await allSections(project.id)).toHaveLength(1);

    const gifUpload = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/document-images`)
      .set(auth(owner.token))
      .field('documentId', String(child.id))
      .attach('file', gif, {
        filename: 'anim.gif',
        contentType: 'image/gif',
      })
      .expect(201);
    const gifImage = gifUpload.body as { id: number; mimeType: string };
    expect(gifImage.mimeType).toBe('image/gif');
    const allStorageKeys = [...storage.objects.keys()];
    expect(allStorageKeys).toHaveLength(3);

    await request(app.getHttpServer())
      .delete(`/api/projects/${project.slug}/documents/${document.id}`)
      .set(auth(owner.token))
      .expect(204);

    expect(storage.objects.size).toBe(1);
    expect(storage.deletedKeys).toEqual(
      expect.arrayContaining([
        storageKeys[0]!,
        expect.stringMatching(/\.gif$/),
      ]),
    );
    for (const deletedImageId of [image.id, gifImage.id]) {
      const deletedImage = await request(app.getHttpServer())
        .get(`/api/document-images/${deletedImageId}`)
        .set(auth(owner.token))
        .expect(404);
      expectError(deletedImage.body, 404, 'document_image_not_found');
    }
    await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/documents/${child.id}`)
      .set(auth(owner.token))
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/document-images/${sectionImage.id}`)
      .set(auth(owner.token))
      .expect(200);
  });
});
