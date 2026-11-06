/* Every real file in content/ against the rules in CONTENT.md. When a volunteer's edit breaks a
 * rule, this is what fails, with the file, the line and what to do.
 */
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { isPagePath, pathFromHash } from '../../utils/paths.ts';
import { loadBasemap } from '../map/basemap.ts';
import { findIntersection } from '../map/intersections.ts';
import { fetchPublic } from '../../test/fetchPublic.ts';
import { checkLayout } from './check.ts';
import { eventOf } from './events.ts';
import { isEventFile, PLACEMENTS, PROBLEMS, SECTIONS, type Layout } from './files.ts';
import type { Block, Inline } from './parse.ts';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const placements = Object.entries(PLACEMENTS) as [string, Layout][];
const eventFiles = [...SECTIONS.keys()].filter(isEventFile);

it('every content file follows the rules in CONTENT.md', () => {
  const problems = [...PROBLEMS];
  for (const [file, layout] of placements) {
    const s = SECTIONS.get(file);
    if (s) problems.push(...checkLayout(s, layout));
  }
  for (const f of eventFiles) problems.push(...checkLayout(SECTIONS.get(f)!, 'event'));
  expect(problems, problems.join('\n')).toEqual([]);
});

it('every content file is placed on a page, and every placement has a file', () => {
  const missing = placements.map(([f]) => f).filter((f) => !SECTIONS.has(f));
  expect(missing, `PLACEMENTS in src/components/content/files.ts lists ${missing.join(', ')}, which doesn't exist in content/`).toEqual([]);
  const unplaced = [...SECTIONS.keys()].filter((f) => !(f in PLACEMENTS) && !f.startsWith('events/'));
  expect(unplaced, `${unplaced.join(', ')} isn't shown anywhere: add it to PLACEMENTS in src/components/content/files.ts and put a <Content file=… /> where it goes, or delete it`).toEqual([]);
});

it('section ids are unique and never a page name', () => {
  const ids = new Map<string, string>();
  for (const [f, s] of SECTIONS) {
    if (!s.id) continue;
    expect(ids.has(s.id), `content/${f}: id "${s.id}" is already used by content/${ids.get(s.id)}`).toBe(false);
    expect(['involved', 'map', 'info', 'cam'], `content/${f}: id "${s.id}" is a page name; old #${s.id} links would open that page instead`).not.toContain(s.id);
    ids.set(s.id, f);
  }
});

it('links between sections go somewhere', () => {
  const ids = new Set([...SECTIONS.values()].map((s) => s.id).filter(Boolean));
  const links: [string, string][] = [];
  const walk = (file: string, nodes: (Block | Inline | object)[]) =>
    JSON.stringify(nodes, (_k, v) => {
      if (v?.t === 'link' && v.href.startsWith('#')) links.push([file, v.href]);
      return v;
    });
  for (const [f, s] of SECTIONS) walk(f, s.blocks);
  for (const [f, hash] of links) {
    const to = pathFromHash(hash);
    expect(to, `content/${f}: ${hash} isn't a page (use #involved/…, #map/… or #info/…)`).not.toBeNull();
    const [page, id] = to!.split('#');
    expect(isPagePath(page!), `content/${f}: ${hash} isn't a page`).toBe(true);
    if (id) expect(ids.has(id), `content/${f}: ${hash} points to a section id that doesn't exist`).toBe(true);
  }
});

it('every photo exists', () => {
  for (const [file, layout] of placements) {
    if (layout !== 'photo') continue;
    const s = SECTIONS.get(file)!;
    for (const k of ['image', 'imageSmall']) {
      const v = s.meta[k];
      if (v) expect(fs.existsSync(path.join(ROOT, 'public', v)), `content/${file}: "${k}" is ${v}, but there's no such file in public/media/`).toBe(true);
    }
  }
});

describe('events', () => {
  beforeAll(async () => {
    vi.stubGlobal('fetch', fetchPublic);
    await loadBasemap('/basemap/');
  });

  it.each(eventFiles)('%s: its map pin can be placed', async (f) => {
    const ev = eventOf(SECTIONS.get(f)!);
    expect(ev, `content/${f}: incomplete settings (see the rules test above)`).not.toBeNull();
    if (ev!.coords) return;
    const pt = await findIntersection(...ev!.at!);
    expect(pt, `content/${f}: can't find "${ev!.at!.join(' & ')}" on the map. Use the City's street names, like "Walmer Rd & Lowther Ave", or give lat and lng instead`).not.toBeNull();
  });

  it('the template is not shown as an event', () => {
    expect(isEventFile('events/_template.md')).toBe(false);
    expect(isEventFile('events/2026-10-30-critical-mass.md')).toBe(true);
  });
});
