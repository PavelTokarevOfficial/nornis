import { randomUUID } from 'node:crypto';
import { PasswordHasher } from '@nestjs/authentication';
import { db } from './db.js';
import { SEED_ACCOUNTS, seedUsers } from './seed-users.js';

const passwordHasher = new PasswordHasher({ logN: 10 });

describe('seedUsers', () => {
  const createdIds: number[] = [];
  const emails: string[] = [];

  it('defines the fixed development accounts in code', () => {
    expect(SEED_ACCOUNTS).toEqual([
      {
        email: 'admin@gmail.com',
        nickname: 'admin',
        password: 'admin',
        role: 'ADMIN',
      },
      {
        email: 'user@gmail.com',
        nickname: 'user',
        password: 'user',
        role: 'USER',
      },
    ]);
  });

  function uniqueEmail(): string {
    const email = `seed-test-${randomUUID()}@example.com`;
    emails.push(email);
    return email;
  }

  function uniqueNickname(): string {
    return `seed-${randomUUID()}`;
  }

  afterAll(async () => {
    for (const id of createdIds) {
      await db.orm.public.User.where({ id }).deleteAll();
    }
    for (const email of emails) {
      const leftover = await db.orm.public.User.where({ email }).first();
      if (leftover) {
        await db.orm.public.User.where({ id: leftover.id }).deleteAll();
      }
    }
    await db.close();
  });

  it('creates missing accounts with normalized email, role and verifiable password once', async () => {
    const adminEmail = uniqueEmail().toUpperCase();
    const userEmail = uniqueEmail();
    const adminNickname = `  ${uniqueNickname().toUpperCase()}  `;
    const userNickname = uniqueNickname();
    const accounts = [
      {
        email: adminEmail,
        nickname: adminNickname,
        password: 'admin',
        role: 'ADMIN' as const,
      },
      {
        email: userEmail,
        nickname: userNickname,
        password: 'user',
        role: 'USER' as const,
      },
    ];

    const hashSpy = vi.spyOn(passwordHasher, 'hash');
    const first = await seedUsers(db, accounts, passwordHasher);
    expect(first).toEqual({
      created: [adminEmail.toLowerCase(), userEmail],
      skipped: [],
    });
    expect(hashSpy).toHaveBeenCalledTimes(2);

    const admin = await db.orm.public.User.where({
      email: adminEmail.toLowerCase(),
    }).first();
    const user = await db.orm.public.User.where({ email: userEmail }).first();
    expect(admin).not.toBeNull();
    expect(user).not.toBeNull();
    createdIds.push(admin!.id, user!.id);
    expect(admin!.role).toBe('ADMIN');
    expect(user!.role).toBe('USER');
    expect(admin!.nickname).toBe(adminNickname.trim().toLowerCase());
    expect(user!.nickname).toBe(userNickname);
    expect(admin!.deletedAt).toBeNull();
    expect(user!.deletedAt).toBeNull();
    expect(admin!.passwordHash).not.toBe('admin');
    await expect(
      passwordHasher.verify('admin', admin!.passwordHash),
    ).resolves.toBe(true);
    await expect(
      passwordHasher.verify('user', user!.passwordHash),
    ).resolves.toBe(true);

    hashSpy.mockClear();
    const second = await seedUsers(db, accounts, passwordHasher);
    expect(second).toEqual({
      created: [],
      skipped: [adminEmail.toLowerCase(), userEmail],
    });
    expect(hashSpy).not.toHaveBeenCalled();

    const adminAgain = await db.orm.public.User.where({
      id: admin!.id,
    }).first();
    const userAgain = await db.orm.public.User.where({ id: user!.id }).first();
    expect(adminAgain).toEqual(admin);
    expect(userAgain).toEqual(user);
  });

  it('never modifies or resurrects a soft-deleted account', async () => {
    const email = uniqueEmail();
    const nickname = uniqueNickname();
    const deletedAt = new Date('2025-01-02T03:04:05.000Z');
    const existing = await db.orm.public.User.create({
      email,
      nickname,
      passwordHash: 'sentinel-password-hash',
      role: 'ADMIN',
      deletedAt,
    });
    createdIds.push(existing.id);

    const result = await seedUsers(
      db,
      [
        {
          email,
          nickname,
          password: 'new-password',
          role: 'USER',
        },
      ],
      passwordHasher,
    );
    expect(result).toEqual({ created: [], skipped: [email] });

    const row = await db.orm.public.User.where({ id: existing.id }).first();
    expect(row).toEqual(existing);
    expect(row!.deletedAt?.getTime()).toBe(deletedAt.getTime());
    expect(row!.passwordHash).toBe('sentinel-password-hash');
    expect(row!.role).toBe('ADMIN');
    expect(row!.nickname).toBe(nickname);
  });
});
