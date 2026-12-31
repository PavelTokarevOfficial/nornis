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

interface PublicUserResponse {
  id: number;
  email: string;
  nickname: string;
  role: 'ADMIN' | 'USER';
  avatarUrl: string | null;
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
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff]);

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

describe('Users (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let passwordHash: string;
  let storage: InMemoryStorage;
  const createdUserIds: number[] = [];

  async function createUser(
    options: { deletedAt?: Date; email?: string; nickname?: string } = {},
  ): Promise<TestUser> {
    const email =
      options.email ?? `users-e2e-${randomUUID()}@example.com`;
    const nickname =
      options.nickname ?? `users-${randomUUID().slice(0, 12)}`;
    const user = await prisma.client.orm.public.User.create({
      email,
      nickname,
      passwordHash,
      role: 'USER',
      ...(options.deletedAt ? { deletedAt: options.deletedAt } : {}),
    });
    createdUserIds.push(user.id);

    let token = '';
    if (!options.deletedAt) {
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200);
      token = (login.body as { accessToken: string }).accessToken;
    }

    return {
      id: user.id,
      email,
      nickname,
      token,
    };
  }

  function auth(token: string): { Authorization: string } {
    return { Authorization: `Bearer ${token}` };
  }

  async function binaryResponse(
    req: request.Test,
  ): Promise<{ headers: Record<string, string>; body: Buffer }> {
    return req.buffer(true).parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });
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

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.client.orm.public.RefreshToken.where((token) =>
        token.userId.in(createdUserIds.map(String)),
      ).deleteAll();
      await prisma.client.orm.public.User.where((user) =>
        user.id.in(createdUserIds),
      ).deleteAll();
    }
    await app.close();
  });

  it('requires authentication for profile endpoints', async () => {
    for (const [method, url] of [
      ['patch', '/api/users/me'],
      ['put', '/api/users/me/avatar'],
      ['get', '/api/users/1/avatar'],
    ] as const) {
      const response = await request(app.getHttpServer())[method](url).expect(
        401,
      );
      expectError(response.body, 401, 'missing_credentials');
    }
  });

  it('updates nickname without a password and rejects conflicts including soft-deleted users', async () => {
    const user = await createUser();
    const other = await createUser({
      deletedAt: new Date(),
      nickname: 'taken-nick',
    });

    const updated = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth(user.token))
      .send({ nickname: '  NewNick  ' })
      .expect(200);

    expect(updated.body).toEqual({
      id: user.id,
      email: user.email,
      nickname: 'newnick',
      role: 'USER',
      avatarUrl: null,
    } satisfies PublicUserResponse);

    const conflict = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth(user.token))
      .send({ nickname: other.nickname })
      .expect(409);
    expectError(conflict.body, 409, 'nickname_taken');

    const me = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set(auth(user.token))
      .expect(200);
    expect((me.body as PublicUserResponse).nickname).toBe('newnick');

    const roleChange = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth(user.token))
      .send({ role: 'ADMIN' })
      .expect(400);
    expectError(roleChange.body, 400, 'validation_failed');

    const empty = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth(user.token))
      .send({})
      .expect(400);
    expectError(empty.body, 400, 'validation_failed');
  });

  it('changes email only with the current password and enforces uniqueness', async () => {
    const user = await createUser();
    const deleted = await createUser({ deletedAt: new Date() });
    const nextEmail = `changed-${randomUUID()}@example.com`;

    const missing = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth(user.token))
      .send({ email: nextEmail })
      .expect(400);
    expectError(missing.body, 400, 'invalid_current_password');

    const wrong = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth(user.token))
      .send({ email: nextEmail, currentPassword: 'wrong password' })
      .expect(400);
    expectError(wrong.body, 400, 'invalid_current_password');

    const taken = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth(user.token))
      .send({ email: deleted.email, currentPassword: PASSWORD })
      .expect(409);
    expectError(taken.body, 409, 'email_taken');

    const updated = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth(user.token))
      .send({
        email: `  ${nextEmail.toUpperCase()} `,
        currentPassword: PASSWORD,
      })
      .expect(200);
    expect((updated.body as PublicUserResponse).email).toBe(nextEmail);

    const oldLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(401);
    expectError(oldLogin.body, 401, 'invalid_credentials');

    const newLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: nextEmail, password: PASSWORD })
      .expect(200);
    expect((newLogin.body as { user: PublicUserResponse }).user.email).toBe(
      nextEmail,
    );
  });

  it('changes password without the current password', async () => {
    const user = await createUser();
    const nextPassword = 'new password without old one';

    const changed = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set(auth(user.token))
      .send({ password: nextPassword })
      .expect(200);
    expect((changed.body as PublicUserResponse).id).toBe(user.id);

    const oldLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(401);
    expectError(oldLogin.body, 401, 'invalid_credentials');

    const newLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: nextPassword })
      .expect(200);
    expect((newLogin.body as { user: PublicUserResponse }).user).toEqual({
      id: user.id,
      email: user.email,
      nickname: user.nickname,
      role: 'USER',
      avatarUrl: null,
    } satisfies PublicUserResponse);
  });

  it('uploads, replaces and serves avatars through storage', async () => {
    const user = await createUser();
    const viewer = await createUser();

    const missing = await request(app.getHttpServer())
      .get(`/api/users/${user.id}/avatar`)
      .set(auth(viewer.token))
      .expect(404);
    expectError(missing.body, 404, 'avatar_not_found');

    const noFile = await request(app.getHttpServer())
      .put('/api/users/me/avatar')
      .set(auth(user.token))
      .expect(400);
    expectError(noFile.body, 400, 'invalid_avatar_type');

    const invalidType = await request(app.getHttpServer())
      .put('/api/users/me/avatar')
      .set(auth(user.token))
      .attach('avatar', Buffer.from('not an image'), {
        filename: 'avatar.txt',
        contentType: 'text/plain',
      })
      .expect(400);
    expectError(invalidType.body, 400, 'invalid_avatar_type');

    const tooLarge = await request(app.getHttpServer())
      .put('/api/users/me/avatar')
      .set(auth(user.token))
      .attach('avatar', Buffer.alloc(TEN_MB + 1), {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect(413);
    expectError(tooLarge.body, 413, 'payload_too_large');

    const uploaded = await request(app.getHttpServer())
      .put('/api/users/me/avatar')
      .set(auth(user.token))
      .attach('avatar', PNG, {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect(200);
    const firstUser = uploaded.body as PublicUserResponse;
    expect(firstUser.avatarUrl).toMatch(
      new RegExp(`^/users/${user.id}/avatar\\?v=\\d+$`),
    );
    expect(storage.objects.size).toBe(1);
    const firstKey = [...storage.objects.keys()][0]!;
    expect(firstKey).toMatch(new RegExp(`^avatars/${user.id}/.+\\.png$`));

    const image = await binaryResponse(
      request(app.getHttpServer())
        .get(`/api/users/${user.id}/avatar`)
        .set(auth(viewer.token))
        .expect(200),
    );
    expect(image.headers['content-type']).toContain('image/png');
    expect(image.headers['cache-control']).toBe('private, max-age=60');
    expect(image.body).toEqual(PNG);

    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    expect(
      (login.body as { user: PublicUserResponse }).user.avatarUrl,
    ).toBe(firstUser.avatarUrl);

    const replaced = await request(app.getHttpServer())
      .put('/api/users/me/avatar')
      .set(auth(user.token))
      .attach('avatar', JPEG, {
        filename: 'avatar.jpg',
        contentType: 'image/jpeg',
      })
      .expect(200);
    const secondUser = replaced.body as PublicUserResponse;
    expect(secondUser.avatarUrl).not.toBe(firstUser.avatarUrl);
    expect(storage.deletedKeys).toContain(firstKey);
    expect(storage.objects.size).toBe(1);

    const replacedImage = await binaryResponse(
      request(app.getHttpServer())
        .get(`/api/users/${user.id}/avatar`)
        .set(auth(user.token))
        .expect(200),
    );
    expect(replacedImage.headers['content-type']).toContain('image/jpeg');
    expect(replacedImage.body).toEqual(JPEG);

    const unknown = await request(app.getHttpServer())
      .get(`/api/users/${user.id + 1000000}/avatar`)
      .set(auth(user.token))
      .expect(404);
    expectError(unknown.body, 404, 'avatar_not_found');
  });
});
