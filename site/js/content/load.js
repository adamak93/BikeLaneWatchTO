/* Fills every <… data-content="folder/file.md"> in the page with that content file, rendered with
 * the element's data-layout (see render() in markdown.js). Files load in parallel.
 * Resolves to a Map of "folder/file.md" → { section, el }, for code that needs a file's settings (js/events.js).
 */
import { parse, render } from './markdown.js';

export async function loadContent(root = document) {
  const loaded = new Map();
  const mounts = [...root.querySelectorAll('[data-content]')];
  await Promise.all(mounts.map(async (el) => {
    const file = `/content/${el.dataset.content}`;
    try {
      const r = await fetch(file);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      // A missing file comes back as the page itself (Cloudflare's single-page-app fallback answers every path).
      if (/text\/html/.test(r.headers.get('content-type') || '')) throw new Error('not found');
      const { section, problems } = parse(await r.text(), file);
      if (problems.length) console.warn(`Content problems (run npm run check):\n${problems.join('\n')}`);
      el.innerHTML = render(section, el.dataset.layout, { eager: 'eager' in el.dataset }); // data-eager: a photo at the top of the first page
      loaded.set(el.dataset.content, { section, el });
    } catch (e) {
      console.error(`${file} failed to load`, e);
      el.innerHTML = '<p class="muted small">This section couldn\'t load. Try refreshing the page.</p>';
    }
  }));
  return loaded;
}
