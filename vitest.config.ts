// The pre-deploy checks (tests/). `npm run check` runs them; `npm run check:build` builds dist/ first,
// so the build-output checks run too (they're skipped while there's no dist/).
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Show the setup warnings (empty SITE_URL, ended events) from passing checks too.
    silent: false,
    // Toronto time is read from the dates themselves; a different machine timezone must not matter.
    env: { TZ: 'UTC' },
  },
})
