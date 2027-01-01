import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The console's own alias, so its pure modules can be tested here.
  resolve: { alias: { '@': fileURLToPath(new URL('./apps/web/src', import.meta.url)) } },
  test: {
    include: [
      'apps/server/**/*.test.ts',
      'apps/workshop/**/*.test.ts',
      'apps/browser/**/*.test.ts',
      'apps/computer/**/*.test.ts',
      'apps/web/src/**/*.test.{ts,tsx}',
      'features/**/*.test.ts',
      'packages/**/*.test.ts',
      'scripts/**/*.test.mjs',
    ],
    exclude: ['**/node_modules/**'],
  },
});
