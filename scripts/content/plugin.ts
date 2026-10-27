// Vite plugin: `import content from 'virtual:content'` gives the app the parsed content/ files.
// Parsing happens here, at build time, so no Markdown library ships to phones. A content problem
// fails the build with a plain-English message (and shows in the browser overlay during dev).
import path from 'node:path';
import type { Plugin } from 'vite';
import { CONTENT_DIR, loadContent } from './load.ts';

const ID = 'virtual:content';
const RESOLVED = `\0${ID}`;

export function content(): Plugin {
  return {
    name: 'blw-content',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return;
      return `export default ${JSON.stringify(loadContent())};`;
    },
    configureServer(server) {
      // Reload when any content file is added, edited or removed.
      server.watcher.add(CONTENT_DIR);
      const reload = (file: string) => {
        if (!path.resolve(file).startsWith(CONTENT_DIR)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('change', reload).on('add', reload).on('unlink', reload);
    },
  };
}
