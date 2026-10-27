import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { content } from './scripts/content/plugin.ts';

// Kept separate from vite.config.ts so tests don't start the Workers runtime.
export default defineConfig({
  plugins: [react(), content()],
  define: { __BASEMAP_VERSION__: JSON.stringify('test') },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/{shared,worker}/**/*.test.ts', 'scripts/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['src/{app,features,lib}/**/*.test.{ts,tsx}'],
          setupFiles: ['./src/test/setup.ts'],
        },
      },
    ],
  },
});
