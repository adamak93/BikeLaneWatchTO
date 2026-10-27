// Runs before every component test (the "dom" project in vitest.config.ts).
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => cleanup());

// Browser APIs jsdom doesn't have, stubbed just enough for components to render.
class NoResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', NoResizeObserver);
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
}));
if (!globalThis.CSS?.escape)
  vi.stubGlobal('CSS', { escape: (s: string) => s.replace(/["\\]/g, '\\$&') });
// No network in tests: anything a component fetches gets a 404 unless a test stubs fetch itself.
vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
