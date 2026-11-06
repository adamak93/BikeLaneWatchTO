// Lint rules. Besides the usual ones, these keep the folders' jobs apart (docs/architecture.md):
//   src/shared/   runs in the browser, the Worker and the tests: no DOM, no React, no Worker code
//   src/worker/   runs on Cloudflare: no React, no browser code
//   everything else in src/ shares code with the Worker only through src/shared/
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const NO_UI = [
  {
    // Not components/bsky/: the Worker runs it too (see tsconfig.worker.json).
    group: [
      '**/app/**',
      '**/components/{content,map,nav,popover,ui}/**',
      '**/pages/**',
      '**/utils/**',
    ],
    message: 'The Worker uses this code, so it can only import from shared/ and config.',
  },
  {
    group: ['react', 'react/*', 'react-dom', 'react-dom/*'],
    message: 'The Worker uses this code, so it cannot use React.',
  },
];

export default defineConfig([
  // v1 files (site/, worker/, tools/*.mjs) are kept only until they're deleted.
  globalIgnores(['dist', '.wrangler', 'site', 'worker', 'tools/*.mjs']),
  {
    files: ['**/*.{js,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'Render outside text as React children, never as HTML.',
        },
      ],
    },
  },
  {
    files: ['src/shared/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...NO_UI,
            {
              group: ['**/worker/**'],
              message: 'shared/ can only import from shared/ and config.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'location',
        'localStorage',
        'sessionStorage',
      ],
    },
  },
  {
    files: ['src/worker/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: NO_UI }] },
  },
  {
    // The Workers runtime treats every named export of the main module as an entry point, and refuses
    // to start if one isn't a handler. Helpers go in jobs.ts.
    files: ['src/worker/index.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ExportNamedDeclaration',
          message:
            'Only the default export is allowed here: the Workers runtime would fail to start.',
        },
      ],
    },
  },
  {
    files: ['src/{app,components,pages,utils}/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/worker/**'], message: 'Share code with the Worker through src/shared/.' },
          ],
        },
      ],
    },
  },
]);
