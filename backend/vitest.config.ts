import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Several integration suites boot independent PostgreSQL instances in memory.
    minWorkers: 1,
    maxWorkers: 2,
    globals: false,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
    },
  },
});
