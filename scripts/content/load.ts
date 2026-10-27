// Reads content/info/*.md and content/works/*.md from disk.
import fs from 'node:fs';
import path from 'node:path';
import { parseAll } from './parse.ts';

export const CONTENT_DIR = path.join(import.meta.dirname, '..', '..', 'content');

function readDir(dir: string): Record<string, string> {
  const full = path.join(CONTENT_DIR, dir);
  if (!fs.existsSync(full)) return {};
  return Object.fromEntries(
    fs
      .readdirSync(full)
      .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
      .sort()
      .map((f) => [f.slice(0, -3), fs.readFileSync(path.join(full, f), 'utf8')]),
  );
}

export const loadContent = () => parseAll({ info: readDir('info'), works: readDir('works') });
