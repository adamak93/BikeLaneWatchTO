/* Runs before every test file. Component tests (jsdom) get the matchers from jest-dom and stand-ins
 * for the few browser APIs jsdom doesn't have. Node tests get nothing extra.
 */
import { afterEach, vi } from 'vitest';

if (typeof window !== 'undefined') {
  await import('@testing-library/jest-dom/vitest'); // toBeInTheDocument() and friends
  const { cleanup } = await import('@testing-library/react');
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  class NoResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('ResizeObserver', NoResizeObserver);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false, // phone layout
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  // jsdom has <dialog> but not its methods.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  Element.prototype.scrollTo ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  // The map's files load from public/; Bluesky, /api/status and the rest get a 404 (no network in tests).
  const { fetchPublic } = await import('./fetchPublic.ts');
  vi.stubGlobal('fetch', fetchPublic);
}
