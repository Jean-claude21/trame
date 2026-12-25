import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.output/**',
      '**/node_modules/**',
      '**/routeTree.gen.ts',
      '**/.tanstack/**',
      '**/src/paraglide/**',
      '.specify/**',
      '.claude/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.mjs'],
    languageOptions: {
      globals: {
        URL: 'readonly',
        console: 'readonly',
        process: 'readonly',
        fetch: 'readonly',
        Response: 'readonly',
        Request: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
  {
    // The console's service worker, and the page to write on without a network (specs 038 and 075).
    files: ['apps/web/public/*.js'],
    languageOptions: {
      globals: Object.fromEntries(
        [
          'self',
          'URL',
          'importScripts',
          'caches',
          'fetch',
          'Response',
          'indexedDB',
          'crypto',
          'trameOutbox',
          'document',
          'navigator',
          'location',
          'addEventListener',
        ].map((name) => [name, 'readonly']),
      ),
    },
  },
  {
    // The bridge runs inside the sandbox as a plain CommonJS script (spec 007).
    files: ['**/*.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { require: 'readonly', process: 'readonly', URL: 'readonly' },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);
