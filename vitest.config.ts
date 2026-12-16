import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 20_000,
    // Ẩn cảnh báo "SQLite is an experimental feature" của Node.js
    execArgv: ['--disable-warning=ExperimentalWarning'],
  },
});
