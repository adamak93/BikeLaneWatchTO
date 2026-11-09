#!/usr/bin/env node
// Writes the files the site reads but nobody should have to keep by hand. Neither is kept in git.
//   content/events/index.json  the event file names (a browser can't list a folder), so an event added
//                              in the CMS or on GitHub shows as soon as its file exists
//   content/map/layers.json    content/map/lanes.yml and removal-work.yml placed on the streets: the
//                              lines the map draws, and the stretches the Worker watches for City permits
//   node tools/build-content.mjs           # into site/ (run by `wrangler deploy`: "build" in wrangler.jsonc)
//   node tools/build-content.mjs dist      # into another copy of the site (tools/release.mjs does this)
// tools/serve.mjs answers both on the fly; tools/check.mjs fails on any row that can't be placed.
// Here, a row that can't be placed is left out with a warning, so one typo can't stop a deploy.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, loadSite } from './site.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HTTPS = /^https:\/\/\S+$/;

/** Event file names in <siteDir>/content/events/, oldest first. Files starting with _ (the template) aren't events. */
export const eventFiles = (siteDir) => fs.readdirSync(path.join(siteDir, 'content', 'events'))
  .filter((f) => f.endsWith('.md') && !f.startsWith('_') && !f.startsWith('.'))
  .sort();

export const eventIndex = (siteDir) => `${JSON.stringify(eventFiles(siteDir), null, 1)}\n`;

export function writeEventIndex(siteDir) {
  const file = path.join(siteDir, 'content', 'events', 'index.json');
  fs.writeFileSync(file, eventIndex(siteDir));
  return { file, count: eventFiles(siteDir).length };
}

const round = (lines) => lines.map((line) => line.map(([lat, lng]) => [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5]));

/**
 * content/map/*.yml → { layers: { lanes, removalWork }, problems }. Rows that can't be placed are left
 * out and described in `problems`, in words for whoever edited them.
 */
export async function mapLayers(siteDir = SITE) {
  const { parseRecords } = await loadSite('js/content/markdown.js');
  const { default: VM } = await loadSite('js/map/vector-map.js');
  VM.load('/basemap/');
  await VM.load();
  const problems = [];
  const read = (name) => {
    const file = path.join(siteDir, 'content', 'map', name);
    if (!fs.existsSync(file)) { problems.push(`content/map/${name} is missing`); return []; }
    const r = parseRecords(fs.readFileSync(file, 'utf8'), `content/map/${name}`);
    problems.push(...r.problems);
    return r.records;
  };
  // Every row needs a street, and either both cross streets (a stretch) or neither (the whole street).
  const place = async (r, at, strict) => {
    const s = (k) => String(r[k] || '').trim();
    const [street, from, to] = [s('street'), s('from'), s('to')];
    if (!street) { problems.push(`${at}: "street" is empty`); return null; }
    if (!from !== !to) { problems.push(`${at}: fill in both "from" and "to", or leave both empty to mean all of ${street}`); return null; }
    if (r.source && !HTTPS.test(s('source'))) problems.push(`${at}: "source" must be a web address starting with https://`);
    const lines = from ? [await VM.streetBetween(street, from, to, { strict })].filter(Boolean) : await VM.wholeStreet(street);
    if (lines.length) return { street, from, to, lines: round(lines) };
    problems.push(from
      ? `${at}: can't follow ${street} from ${from} to ${to}. Use the City's street names (like "Bloor St W" and "Royal York Rd"), and check that both cross ${street}`
      : `${at}: there's no street named exactly "${street}" on the map. Use the City's name, like "Queen's Park Cres E"`);
    return null;
  };

  const lanes = [];
  for (const r of read('lanes.yml')) {
    const at = `content/map/lanes.yml, line ${r.line}`;
    const status = String(r.status || '').trim().toLowerCase();
    if (!['at risk', 'removed'].includes(status)) { problems.push(`${at}: "status" must be "at risk" or "removed" (got "${r.status || ''}")`); continue; }
    if (r.since && !DATE.test(r.since)) problems.push(`${at}: "since" must be a date like 2026-11-20`);
    const placed = await place(r, at, true);
    if (placed) lanes.push({ id: `lane-${lanes.length + 1}`, ...placed, status: status === 'removed' ? 'removed' : 'at-risk', since: r.since || '', note: r.note || '', source: r.source || '' });
  }

  const removalWork = [];
  for (const r of read('removal-work.yml')) {
    const at = `content/map/removal-work.yml, line ${r.line}`;
    for (const k of ['start', 'end']) if (r[k] && !DATE.test(r[k])) problems.push(`${at}: "${k}" must be a date like 2026-10-13`);
    if (!r.from || !r.to) { problems.push(`${at}: removal work needs "from" and "to" (the cross streets at each end)`); continue; }
    const placed = await place(r, at, false); // a straight line is better than nothing for work happening now
    if (placed) removalWork.push({ id: `works-${removalWork.length + 1}`, ...placed, title: r.title || `${placed.street}: ${placed.from} to ${placed.to}`, start: r.start || '', end: r.end || '', details: r.details || '', source: r.source || '' });
  }
  return { layers: { v: 1, lanes, removalWork }, problems };
}

export async function writeMapLayers(siteDir) {
  const { layers, problems } = await mapLayers(siteDir);
  const file = path.join(siteDir, 'content', 'map', 'layers.json');
  fs.writeFileSync(file, `${JSON.stringify(layers)}\n`);
  return { file, layers, problems };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.resolve(ROOT, process.argv[2] || 'site');
  const ev = writeEventIndex(dir);
  console.log(`${path.relative(ROOT, ev.file)}: ${ev.count} event file(s)`);
  const map = await writeMapLayers(dir);
  console.log(`${path.relative(ROOT, map.file)}: ${map.layers.lanes.length} lane stretch(es), ${map.layers.removalWork.length} removal work`);
  for (const p of map.problems) console.warn(`  ! left out: ${p}`);
}
