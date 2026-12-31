import { createHash, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

interface TokenPairResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

interface LoginResponse extends TokenPairResponse {
  user: {
    id: number;
    email: string;
    nickname: string;
    role: 'ADMIN' | 'USER';
    avatarUrl: string | null;
  };
}

interface ErrorResponse {
  statusCode: number;
  errorCode: string;
  message: string;
  details?: { fields?: Array<{ field: string; messages: string[] }> };
}

const PASSWORD = 'correct horse battery staple';
const PASSWORD_HASHER = new PasswordHasher({ logN: 10 });
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('base64url');
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const [, payload] = token.split('.');
  if (!payload) {
    throw new Error('Token has no payload');
  }
  return JSON.parse(
    Buffer.from(payload, 'base64url').toString('utf8'),
  ) as Record<string, unknown>;
}

function expectStructuredError(
  body: unknown,
  statusCode: number,
  errorCode: string,
): ErrorResponse {
  const error = body as ErrorResponse;
  expect(error.statusCode).toBe(statusCode);
  expect(error.errorCode).toBe(errorCode);
  expect(typeof error.message).toBe('string');
  expect(JSON.stringify(error)).not.toContain('passwordHash');
  expect(JSON.stringify(error)).not.toContain('$scrypt$');
  return error;
}

describe('Authentication (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let passwordHash: string;
  const createdUserIds: number[] = [];

  async function createUser(
    options: { role?: 'ADMIN' | 'USER'; deletedAt?: Date } = {},
  ): Promise<{
    id: number;
    email: string;
    nickname: string;
    role: 'ADMIN' | 'USER';
  }> {
    const email = `auth-e2e-${randomUUID()}@example.com`;
    const nickname = `auth-${randomUUID()}`;
    const user = await prisma.client.orm.public.User.create({
      email,
      nickname,
      passwordHash,
      role: options.role ?? 'USER',
      ...(options.deletedAt ? { deletedAt: options.deletedAt } : {}),
    });
    createdUserIds.push(user.id);
    return {
      id: user.id,
      email: user.email,
      nickname: user.nickname,
      role: user.role,
      avatarUrl: null,
    };
  }

  async function refreshTokenRows(userId: number) {
    return prisma.client.orm.public.RefreshToken.where({
      userId: String(userId),
    }).all();
  }

  beforeAll(async () => {
    passwordHash = await PASSWORD_HASHER.hash(PASSWORD);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PasswordHasher)
      .useValue(PASSWORD_HASHER)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    for (const id of createdUserIds) {
      await prisma.client.orm.public.RefreshToken.where({
        userId: String(id),
      }).deleteAll();
      await prisma.client.orm.public.User.where({ id }).deleteAll();
    }
    await app.close();
  });

  describe('POST /api/auth/login', () => {
    it('returns tokens and the public user with configured token lifetimes', async () => {
      const user = await createUser();
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: `  ${user.email.toUpperCase()} `, password: PASSWORD })
        .expect(200);
      const body = response.body as LoginResponse;

      expect(body.user).toEqual(user);
      expect(body.expiresIn).toBe(15 * 60);
      expect(typeof body.accessToken).toBe('string');
      expect(typeof body.refreshToken).toBe('string');
      expect(JSON.stringify(body)).not.toContain('passwordHash');
      expect(JSON.stringify(body)).not.toContain('$scrypt$');

      const payload = decodeJwtPayload(body.accessToken);
      expect(payload.sub).toBe(String(user.id));
      expect(Number(payload.exp) - Number(payload.iat)).toBe(15 * 60);
      expect(payload.role).toBeUndefined();

      const rows = await refreshTokenRows(user.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.id).toBe(sha256(body.refreshToken));
      const tokenLifetime =
        rows[0]!.expiresAt.getTime() - rows[0]!.createdAt.getTime();
      const familyLifetime =
        rows[0]!.familyExpiresAt.getTime() - rows[0]!.createdAt.getTime();
      expect(tokenLifetime).toBeGreaterThan(THIRTY_DAYS_MS - 1_000);
      expect(tokenLifetime).toBeLessThanOrEqual(THIRTY_DAYS_MS);
      expect(familyLifetime).toBeGreaterThan(THIRTY_DAYS_MS - 1_000);
      expect(familyLifetime).toBeLessThanOrEqual(THIRTY_DAYS_MS);
    });

    it('returns the same 401 for wrong password, unknown email and soft-deleted users', async () => {
      const active = await createUser();
      const deleted = await createUser({ deletedAt: new Date() });

      const responses = await Promise.all([
        request(app.getHttpServer())
          .post('/api/auth/login')
          .send({ email: active.email, password: 'wrong password' }),
        request(app.getHttpServer())
          .post('/api/auth/login')
          .send({
            email: `unknown-${randomUUID()}@example.com`,
            password: PASSWORD,
          }),
        request(app.getHttpServer())
          .post('/api/auth/login')
          .send({ email: deleted.email, password: PASSWORD }),
        request(app.getHttpServer())
          .post('/api/auth/login')
          .send({ email: deleted.email, password: 'wrong password' }),
      ]);

      for (const response of responses) {
        expect(response.status).toBe(401);
        expectStructuredError(response.body, 401, 'invalid_credentials');
        expect(response.body).toEqual({
          statusCode: 401,
          errorCode: 'invalid_credentials',
          message: 'Invalid email or password',
        });
        expect(JSON.stringify(response.body)).not.toContain('deleted');
      }
      await expect(refreshTokenRows(active.id)).resolves.toHaveLength(0);
      await expect(refreshTokenRows(deleted.id)).resolves.toHaveLength(0);
    });

    it('rejects invalid bodies with structured validation errors', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'not-an-email', password: '', extra: 'field' })
        .expect(400);
      const error = expectStructuredError(
        response.body,
        400,
        'validation_failed',
      );

      expect(error.message).toBe('Validation failed');
      expect(error.details?.fields?.map((field) => field.field)).toEqual(
        expect.arrayContaining(['email', 'password', 'extra']),
      );
      expect(JSON.stringify(error)).not.toContain('at ');
    });
  });

  describe('GET /api/auth/me', () => {
    it('requires a bearer token with an RFC 6750 challenge', async () => {
      const missing = await request(app.getHttpServer())
        .get('/api/auth/me')
        .expect(401);
      expectStructuredError(missing.body, 401, 'missing_credentials');
      expect(missing.headers['www-authenticate']).toContain('Bearer');
      expect(missing.headers['www-authenticate']).toContain('realm="api"');

      const malformed = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', 'Bearer not-a-jwt')
        .expect(401);
      expectStructuredError(malformed.body, 401, 'unauthorized');
      expect(malformed.headers['www-authenticate']).toContain('invalid_token');
    });

    it('returns the current user and reflects role and soft-delete changes immediately', async () => {
      const user = await createUser();
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: user.email, password: PASSWORD })
        .expect(200);
      const { accessToken, refreshToken } = login.body as LoginResponse;

      const me = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect(me.body).toEqual(user);

      await prisma.client.orm.public.User.where({ id: user.id }).updateFirst({
        role: 'ADMIN',
      });
      const promoted = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect((promoted.body as { role: string }).role).toBe('ADMIN');

      await prisma.client.orm.public.User.where({ id: user.id }).updateFirst({
        deletedAt: new Date(),
      });
      const afterDelete = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(401);
      expect(afterDelete.headers['www-authenticate']).toContain('Bearer');

      const loginAfterDelete = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: user.email, password: PASSWORD })
        .expect(401);
      expect(loginAfterDelete.body).toEqual({
        statusCode: 401,
        errorCode: 'invalid_credentials',
        message: 'Invalid email or password',
      });

      const refreshAfterDelete = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken })
        .expect(401);
      expectStructuredError(refreshAfterDelete.body, 401, 'unauthorized');
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('rotates tokens, detects reuse and revokes the family', async () => {
      const user = await createUser();
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: user.email, password: PASSWORD })
        .expect(200);
      const first = login.body as LoginResponse;

      const refreshed = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken: first.refreshToken })
        .expect(200);
      const second = refreshed.body as TokenPairResponse;
      expect(second.refreshToken).not.toBe(first.refreshToken);
      expect(second.expiresIn).toBe(15 * 60);

      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${second.accessToken}`)
        .expect(200);

      const reused = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken: first.refreshToken })
        .expect(401);
      expectStructuredError(reused.body, 401, 'unauthorized');

      const afterReuse = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken: second.refreshToken })
        .expect(401);
      expectStructuredError(afterReuse.body, 401, 'unauthorized');

      const invalid = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken: 'not-a-token' })
        .expect(401);
      expectStructuredError(invalid.body, 401, 'unauthorized');

      const missing = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({})
        .expect(400);
      expectStructuredError(missing.body, 400, 'validation_failed');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('revokes only the refresh-token family of the presented token', async () => {
      const user = await createUser();
      const loginFirst = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: user.email, password: PASSWORD })
        .expect(200);
      const loginSecond = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: user.email, password: PASSWORD })
        .expect(200);
      const first = loginFirst.body as LoginResponse;
      const second = loginSecond.body as LoginResponse;

      const logout = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .send({ refreshToken: first.refreshToken })
        .expect(204);
      expect(logout.text).toBe('');

      await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken: first.refreshToken })
        .expect(401);

      await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken: second.refreshToken })
        .expect(200);

      await request(app.getHttpServer())
        .post('/api/auth/logout')
        .send({ refreshToken: first.refreshToken })
        .expect(204);
      await request(app.getHttpServer())
        .post('/api/auth/logout')
        .send({ refreshToken: 'not-a-token' })
        .expect(204);
    });
  });
});
