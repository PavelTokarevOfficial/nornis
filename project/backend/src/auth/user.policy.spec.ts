import { UserPolicy } from './user.policy.js';

describe('UserPolicy', () => {
  const policy = new UserPolicy();

  it('allows both current roles with identical access', () => {
    expect(
      policy.access({
        id: 1,
        email: 'admin@gmail.com',
        nickname: 'admin',
        role: 'ADMIN',
      }),
    ).toBe(true);
    expect(
      policy.access({
        id: 2,
        email: 'user@gmail.com',
        nickname: 'user',
        role: 'USER',
      }),
    ).toBe(true);
  });

  it('denies guests', () => {
    expect(policy.access(null)).toBe(false);
  });
});
