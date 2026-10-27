import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// The folder rules come from docs/rewrite-plan.md ("Rules every contributor follows").
const NO_UI_IMPORTS = [
  {
    group: ['**/app/**', '**/features/**', '**/lib/**'],
    message: 'The Worker imports this code, so it can only import from shared/.',
  },
  {
    group: ['react', 'react/*', 'react-dom', 'react-dom/*'],
    message: 'The Worker imports this code, so it cannot use React.',
  },
];

export default defineConfig([
  globalIgnores([
    'dist',
    '.wrangler',
    'playwright-report',
    'test-results',
    'worker-configuration.d.ts',
    // Ported unchanged from v1; replaced by the planned map rework.
    'src/features/map/vector-map.js',
    // v1, kept as a reference until each part is ported, then deleted.
    'site',
    'worker',
    'tools',
  ]),
  {
    files: ['**/*.{js,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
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
    // shared/ runs in the browser, the Worker and Node tests.
    files: ['src/shared/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...NO_UI_IMPORTS,
            { group: ['**/worker/**'], message: 'shared/ can only import from shared/.' },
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
    // The Workers runtime treats every named export of the main module as an entry point, and refuses
    // to start if one isn't a handler. Put helpers in other modules (jobs.ts).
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
    files: ['src/worker/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: NO_UI_IMPORTS }] },
  },
  {
    // The browser code shares logic with the Worker through shared/, never by importing Worker code.
    files: ['src/{app,features,lib}/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/worker/**'], message: 'Share code with the Worker through shared/.' },
          ],
        },
      ],
    },
  },
]);
