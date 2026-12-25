import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 120000,
    pool: 'forks',
    env: {
      // Tests run with a key so the sealed columns are exercised for real.
      FIELD_ENCRYPTION_KEY: '9f2c1e4a7b3d6058c1a2b3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718',
    },
  },
});
