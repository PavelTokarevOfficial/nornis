import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://nornis:nornis@localhost:5432/nornis',
      JWT_SECRET: 'test-jwt-secret-that-is-at-least-32-bytes-long',
      SEED_ADMIN_PASSWORD: 'admin-seed-test-password',
      SEED_USER_PASSWORD: 'user-seed-test-password',
    },
  },
});
