import { defineConfig } from 'vitest/config';

/** Security-rules tests: need the Database emulator (npm run test:rules starts it). */
export default defineConfig({
  test: {
    include: ['src/net/__tests__/**/*.rules.ts'],
    testTimeout: 20000,
    fileParallelism: false,
  },
});
