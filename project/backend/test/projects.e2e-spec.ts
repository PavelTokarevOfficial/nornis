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
const TEN_MB = 10 * 1024 * 1024;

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

describe('Projects (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let passwordHash: string;
  let storage: InMemoryStorage;
  const createdUserIds: number[] = [];

  async function createUser(): Promise<TestUser> {
    const email = `projects-e2e-${randomUUID()}@example.com`;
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
    data: {
      title: string;
      description?: string;
      visibility?: 'PUBLIC' | 'PRIVATE';
      cover?: { buffer: Buffer; filename: string; contentType: string };
    },
  ) {
    let req = request(app.getHttpServer())
      .post('/api/projects')
      .set(auth(token))
      .field('title', data.title);

    if (data.description !== undefined) {
      req = req.field('description', data.description);
    }
    if (data.visibility !== undefined) {
      req = req.field('visibility', data.visibility);
    }
    if (data.cover) {
      req = req.attach('cover', data.cover.buffer, {
        filename: data.cover.filename,
        contentType: data.cover.contentType,
      });
    }

    return req.expect(201);
  }

  beforeEach(() => {
    storage?.objects.clear();
    if (storage) {
      storage.deletedKeys.length = 0;
    }
  });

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
      .get('/api/projects')
      .expect(401);
    expectError(response.body, 401, 'missing_credentials');
  });

  it('creates projects with generated transliterated slugs and collision suffixes', async () => {
    const owner = await createUser();
    const title = 'Мой Проект';
    const expectedBase = 'moy-proekt';

    const first = await createProject(owner.token, {
      title,
      description: 'Описание проекта',
      visibility: 'PUBLIC',
    });
    const firstBody = first.body as {
      id: number;
      slug: string;
      title: string;
      description: string;
      visibility: string;
      owner: { id: number; nickname: string };
      members: unknown[];
      isOwner: boolean;
      myPermission: string | null;
      coverUrl: string | null;
    };
    expect(firstBody.title).toBe(title);
    expect(firstBody.description).toBe('Описание проекта');
    expect(firstBody.visibility).toBe('PUBLIC');
    expect(firstBody.slug).toMatch(
      new RegExp(`^${expectedBase}(?:-\\d+)?$`),
    );
    expect(firstBody.owner).toEqual({
      id: owner.id,
      nickname: owner.nickname,
      avatarUrl: null,
    });
    expect(firstBody.members).toEqual([]);
    expect(firstBody.isOwner).toBe(true);
    expect(firstBody.myPermission).toBeNull();
    expect(firstBody.coverUrl).toBeNull();

    const second = await createProject(owner.token, { title });
    const secondSlug = (second.body as { slug: string }).slug;
    const firstSuffix =
      firstBody.slug === expectedBase
        ? 0
        : Number(firstBody.slug.slice(expectedBase.length + 1));
    expect(secondSlug).toBe(`${expectedBase}-${firstSuffix + 1}`);

    const list = await request(app.getHttpServer())
      .get('/api/projects')
      .set(auth(owner.token))
      .expect(200);
    const listedIds = (list.body as Array<{ id: number }>).map((p) => p.id);
    expect(listedIds).toContain(firstBody.id);
    expect(listedIds).toContain((second.body as { id: number }).id);
  });

  it('keeps the slug when the title changes and validates manual slug updates', async () => {
    const owner = await createUser();
    const created = await createProject(owner.token, { title: 'Alpha Beta' });
    const project = created.body as { id: number; slug: string };
    expect(project.slug).toBe('alpha-beta');

    const renamed = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}`)
      .set(auth(owner.token))
      .send({ title: 'Gamma Delta' })
      .expect(200);
    expect(renamed.body).toMatchObject({
      id: project.id,
      slug: 'alpha-beta',
      title: 'Gamma Delta',
    });

    const invalid = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}`)
      .set(auth(owner.token))
      .send({ slug: 'Invalid--Slug' })
      .expect(400);
    expectError(invalid.body, 400, 'validation_failed');
    expect(
      (invalid.body as { details: { fields: Array<{ field: string }> } })
        .details.fields.map((f) => f.field),
    ).toContain('slug');

    const other = (await createProject(owner.token, { title: 'Other Project' }))
      .body as { slug: string };
    const duplicate = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}`)
      .set(auth(owner.token))
      .send({ slug: other.slug })
      .expect(409);
    expectError(duplicate.body, 409, 'slug_taken');

    const updated = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}`)
      .set(auth(owner.token))
      .send({ slug: 'custom-slug-2' })
      .expect(200);
    expect((updated.body as { slug: string }).slug).toBe('custom-slug-2');

    await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}`)
      .set(auth(owner.token))
      .expect(404);
    await request(app.getHttpServer())
      .get('/api/projects/custom-slug-2')
      .set(auth(owner.token))
      .expect(200);
  });

  it('enforces visibility, owner-only settings and private access', async () => {
    const owner = await createUser();
    const viewer = await createUser();
    const created = await createProject(owner.token, {
      title: `Public ${randomUUID().slice(0, 4)}`,
    });
    const project = created.body as { id: number; slug: string };

    const asViewer = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}`)
      .set(auth(viewer.token))
      .expect(200);
    expect(asViewer.body).toMatchObject({
      id: project.id,
      isOwner: false,
      myPermission: null,
    });

    const viewerList = await request(app.getHttpServer())
      .get('/api/projects')
      .set(auth(viewer.token))
      .expect(200);
    expect((viewerList.body as Array<{ id: number }>).map((p) => p.id)).toContain(
      project.id,
    );

    const forbiddenUpdate = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}`)
      .set(auth(viewer.token))
      .send({ title: 'Hacked' })
      .expect(403);
    expectError(forbiddenUpdate.body, 403, 'owner_only');

    const forbiddenMembers = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/members`)
      .set(auth(viewer.token))
      .expect(403);
    expectError(forbiddenMembers.body, 403, 'owner_only');

    const privatized = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}`)
      .set(auth(owner.token))
      .send({ visibility: 'PRIVATE' })
      .expect(200);
    expect((privatized.body as { visibility: string }).visibility).toBe(
      'PRIVATE',
    );

    const hiddenDetail = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}`)
      .set(auth(viewer.token))
      .expect(404);
    expectError(hiddenDetail.body, 404, 'project_not_found');

    const hiddenList = await request(app.getHttpServer())
      .get('/api/projects')
      .set(auth(viewer.token))
      .expect(200);
    expect(
      (hiddenList.body as Array<{ id: number }>).map((p) => p.id),
    ).not.toContain(project.id);

    const ownerList = await request(app.getHttpServer())
      .get('/api/projects')
      .set(auth(owner.token))
      .expect(200);
    expect((ownerList.body as Array<{ id: number }>).map((p) => p.id)).toContain(
      project.id,
    );
  });

  it('searches users by nickname and manages project members', async () => {
    const owner = await createUser();
    const member = await createUser();
    const created = await createProject(owner.token, {
      title: `Private ${randomUUID().slice(0, 4)}`,
      visibility: 'PRIVATE',
    });
    const project = created.body as { id: number; slug: string };

    const search = await request(app.getHttpServer())
      .get('/api/users/search')
      .query({ q: member.nickname.slice(2, 9).toUpperCase() })
      .set(auth(owner.token))
      .expect(200);
    expect(search.body).toEqual(
      expect.arrayContaining([
        { id: member.id, nickname: member.nickname },
      ]),
    );
    expect(JSON.stringify(search.body)).not.toContain(member.email);

    const emptySearch = await request(app.getHttpServer())
      .get('/api/users/search')
      .set(auth(owner.token))
      .expect(200);
    expect(emptySearch.body).toEqual([]);

    const unknown = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/members`)
      .set(auth(owner.token))
      .send({ nickname: `missing-${randomUUID()}` })
      .expect(404);
    expectError(unknown.body, 404, 'user_not_found');

    const addOwner = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/members`)
      .set(auth(owner.token))
      .send({ nickname: owner.nickname })
      .expect(400);
    expectError(addOwner.body, 400, 'owner_cannot_be_member');

    const added = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/members`)
      .set(auth(owner.token))
      .send({ nickname: member.nickname })
      .expect(201);
    expect(added.body).toEqual({
      userId: member.id,
      nickname: member.nickname,
      avatarUrl: null,
      permission: 'READ',
    });

    const duplicate = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/members`)
      .set(auth(owner.token))
      .send({ nickname: member.nickname })
      .expect(409);
    expectError(duplicate.body, 409, 'member_exists');

    const memberDetail = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}`)
      .set(auth(member.token))
      .expect(200);
    expect(memberDetail.body).toMatchObject({
      id: project.id,
      isOwner: false,
      myPermission: 'READ',
    });

    const memberUpdate = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}`)
      .set(auth(member.token))
      .send({ title: 'Forbidden' })
      .expect(403);
    expectError(memberUpdate.body, 403, 'owner_only');

    const list = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/members`)
      .set(auth(owner.token))
      .expect(200);
    expect(list.body).toEqual({
      owner: { id: owner.id, nickname: owner.nickname, avatarUrl: null },
      members: [
        {
          userId: member.id,
          nickname: member.nickname,
          avatarUrl: null,
          permission: 'READ',
        },
      ],
    });

    const changed = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/members/${member.id}`)
      .set(auth(owner.token))
      .send({ permission: 'EDIT' })
      .expect(200);
    expect(changed.body).toEqual({
      userId: member.id,
      nickname: member.nickname,
      avatarUrl: null,
      permission: 'EDIT',
    });

    const changedList = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/members`)
      .set(auth(owner.token))
      .expect(200);
    expect(changedList.body).toMatchObject({
      members: [{ userId: member.id, permission: 'EDIT' }],
    });

    const demoteOwner = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}/members/${owner.id}`)
      .set(auth(owner.token))
      .send({ permission: 'READ' })
      .expect(400);
    expectError(demoteOwner.body, 400, 'owner_cannot_be_modified');

    const removeOwner = await request(app.getHttpServer())
      .delete(`/api/projects/${project.slug}/members/${owner.id}`)
      .set(auth(owner.token))
      .expect(400);
    expectError(removeOwner.body, 400, 'owner_cannot_be_modified');

    const removeMissing = await request(app.getHttpServer())
      .delete(`/api/projects/${project.slug}/members/999999`)
      .set(auth(owner.token))
      .expect(404);
    expectError(removeMissing.body, 404, 'member_not_found');

    await request(app.getHttpServer())
      .delete(`/api/projects/${project.slug}/members/${member.id}`)
      .set(auth(owner.token))
      .expect(204);

    const removedDetail = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}`)
      .set(auth(member.token))
      .expect(404);
    expectError(removedDetail.body, 404, 'project_not_found');

    const removeAgain = await request(app.getHttpServer())
      .delete(`/api/projects/${project.slug}/members/${member.id}`)
      .set(auth(owner.token))
      .expect(404);
    expectError(removeAgain.body, 404, 'member_not_found');
  });

  it('includes user avatar URLs in project lists, details and member responses', async () => {
    const owner = await createUser();
    const member = await createUser();
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

    const ownerAvatar = await request(app.getHttpServer())
      .put('/api/users/me/avatar')
      .set(auth(owner.token))
      .attach('avatar', png, {
        filename: 'owner.png',
        contentType: 'image/png',
      })
      .expect(200);
    const memberAvatar = await request(app.getHttpServer())
      .put('/api/users/me/avatar')
      .set(auth(member.token))
      .attach('avatar', png, {
        filename: 'member.png',
        contentType: 'image/png',
      })
      .expect(200);
    const ownerAvatarUrl = (ownerAvatar.body as { avatarUrl: string }).avatarUrl;
    const memberAvatarUrl = (memberAvatar.body as { avatarUrl: string })
      .avatarUrl;
    expect(ownerAvatarUrl).toMatch(
      new RegExp(`^/users/${owner.id}/avatar\\?v=\\d+$`),
    );
    expect(memberAvatarUrl).toMatch(
      new RegExp(`^/users/${member.id}/avatar\\?v=\\d+$`),
    );

    const created = await createProject(owner.token, {
      title: `Avatars ${randomUUID().slice(0, 4)}`,
    });
    const project = created.body as { id: number; slug: string };
    const added = await request(app.getHttpServer())
      .post(`/api/projects/${project.slug}/members`)
      .set(auth(owner.token))
      .send({ nickname: member.nickname })
      .expect(201);
    expect(added.body).toMatchObject({
      userId: member.id,
      nickname: member.nickname,
      avatarUrl: memberAvatarUrl,
      permission: 'READ',
    });

    const list = await request(app.getHttpServer())
      .get('/api/projects')
      .set(auth(owner.token))
      .expect(200);
    const listed = (
      list.body as Array<{
        id: number;
        owner: { id: number; avatarUrl: string | null };
        members: Array<{ userId: number; avatarUrl: string | null }>;
      }>
    ).find((entry) => entry.id === project.id);
    expect(listed?.owner).toEqual({
      id: owner.id,
      nickname: owner.nickname,
      avatarUrl: ownerAvatarUrl,
    });
    expect(listed?.members).toEqual([
      {
        userId: member.id,
        nickname: member.nickname,
        avatarUrl: memberAvatarUrl,
        permission: 'READ',
      },
    ]);

    const detail = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}`)
      .set(auth(owner.token))
      .expect(200);
    expect(detail.body).toMatchObject({
      owner: { avatarUrl: ownerAvatarUrl },
      members: [{ avatarUrl: memberAvatarUrl }],
    });

    const members = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/members`)
      .set(auth(owner.token))
      .expect(200);
    expect(members.body).toEqual({
      owner: {
        id: owner.id,
        nickname: owner.nickname,
        avatarUrl: ownerAvatarUrl,
      },
      members: [
        {
          userId: member.id,
          nickname: member.nickname,
          avatarUrl: memberAvatarUrl,
          permission: 'READ',
        },
      ],
    });
  });

  it('uploads, serves and replaces project covers and validates cover files', async () => {
    const owner = await createUser();
    const viewer = await createUser();
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

    const created = await createProject(owner.token, {
      title: `Cover ${randomUUID().slice(0, 4)}`,
      cover: {
        buffer: jpeg,
        filename: 'cover.jpg',
        contentType: 'image/jpeg',
      },
    });
    const project = created.body as { slug: string; coverUrl: string };
    expect(project.coverUrl).toMatch(
      new RegExp(`^/projects/${project.slug}/cover\\?v=\\d+$`),
    );
    expect(storage.objects.size).toBe(1);
    const [oldKey] = [...storage.objects.keys()];

    const cover = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/cover`)
      .set(auth(viewer.token))
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(cover.headers['content-type']).toContain('image/jpeg');
    expect(cover.body).toEqual(jpeg);

    const changed = await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}`)
      .set(auth(owner.token))
      .attach('cover', png, {
        filename: 'cover.png',
        contentType: 'image/png',
      })
      .expect(200);
    expect((changed.body as { coverUrl: string }).coverUrl).not.toBe(
      project.coverUrl,
    );
    expect(storage.deletedKeys).toContain(oldKey);
    expect(storage.objects.size).toBe(1);

    const newCover = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/cover`)
      .set(auth(owner.token))
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(newCover.headers['content-type']).toContain('image/png');
    expect(newCover.body).toEqual(png);

    const invalidType = await request(app.getHttpServer())
      .post('/api/projects')
      .set(auth(owner.token))
      .field('title', `Bad cover ${randomUUID().slice(0, 4)}`)
      .attach('cover', Buffer.from('hello'), {
        filename: 'cover.txt',
        contentType: 'text/plain',
      })
      .expect(400);
    expectError(invalidType.body, 400, 'invalid_cover_type');

    const tooLarge = await request(app.getHttpServer())
      .post('/api/projects')
      .set(auth(owner.token))
      .field('title', `Large cover ${randomUUID().slice(0, 4)}`)
      .attach('cover', Buffer.alloc(TEN_MB + 1), {
        filename: 'large.jpg',
        contentType: 'image/jpeg',
      })
      .expect(413);
    expectError(tooLarge.body, 413, 'payload_too_large');

    await request(app.getHttpServer())
      .patch(`/api/projects/${project.slug}`)
      .set(auth(owner.token))
      .send({ visibility: 'PRIVATE' })
      .expect(200);

    const hiddenCover = await request(app.getHttpServer())
      .get(`/api/projects/${project.slug}/cover`)
      .set(auth(viewer.token))
      .expect(404);
    expectError(hiddenCover.body, 404, 'project_not_found');
  });

  it('returns structured validation errors for invalid project payloads', async () => {
    const owner = await createUser();

    const missingTitle = await request(app.getHttpServer())
      .post('/api/projects')
      .set(auth(owner.token))
      .send({ description: 'no title' })
      .expect(400);
    expectError(missingTitle.body, 400, 'validation_failed');
    expect(
      (
        missingTitle.body as {
          details: { fields: Array<{ field: string }> };
        }
      ).details.fields.map((field) => field.field),
    ).toContain('title');

    const extraField = await request(app.getHttpServer())
      .post('/api/projects')
      .set(auth(owner.token))
      .send({ title: 'Valid', unknown: 'field' })
      .expect(400);
    expectError(extraField.body, 400, 'validation_failed');

    const invalidVisibility = await request(app.getHttpServer())
      .post('/api/projects')
      .set(auth(owner.token))
      .send({ title: 'Valid', visibility: 'SECRET' })
      .expect(400);
    expectError(invalidVisibility.body, 400, 'validation_failed');
  });
});
