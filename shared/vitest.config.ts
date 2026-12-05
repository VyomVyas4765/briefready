import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: ['src/globals.d.ts', 'src/index.ts'],
      reporter: ['text-summary', 'html'],
      // The engine is pure logic: keep it well covered.
      thresholds: { lines: 90, functions: 90, statements: 90 },
    },
  },
});
