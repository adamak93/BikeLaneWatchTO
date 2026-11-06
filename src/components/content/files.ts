/* Every content file, bundled into the site at build time and parsed once.
 *
 * PLACEMENTS lists each file that appears on a page and the layout it's shown with (see
 * src/components/content/layouts.tsx). Components show a file with <Content file="involved/hero.md" />,
 * and TypeScript rejects a name that isn't listed here. The tests check that every file in content/
 * is listed (except events, which are all shown) and that every listed file follows its layout's rules.
 *
 * To add a section: write the .md file, add it here, and put a <Content file=… /> where it goes.
 */
import { eventOf, type SiteEvent } from './events.ts';
import { parse, type Section } from './parse.ts';

export type Layout = 'section' | 'hero' | 'emergency' | 'boxed' | 'event' | 'photo';

export const PLACEMENTS = {
  // Get involved (the landing page): src/features/involved/InvolvedTab.tsx
  'involved/photo.md': 'photo',
  'involved/hero.md': 'hero',
  'involved/volunteer.md': 'section',
  'involved/donate.md': 'section',
  'involved/stay-updated.md': 'section',
  'involved/key-dates.md': 'section',
  'involved/closed-lane.md': 'boxed',
  // Map: src/features/map/
  'map/note.md': 'section',
  'map/before-reporting.md': 'section',
  // Rights & info: src/features/info/InfoTab.tsx
  'info/disclaimer.md': 'section',
  'info/emergency.md': 'emergency',
  'info/legal-help.md': 'section',
  'info/what-to-bring.md': 'section',
  'info/rights.md': 'section',
  'info/removals.md': 'section',
  'info/verification.md': 'section',
  'info/privacy.md': 'section',
  'info/footer.md': 'section',
} as const satisfies Record<string, Layout>;

export type ContentFile = keyof typeof PLACEMENTS;

/** Raw text of every .md file under content/, keyed by its path from the repo root ('/content/info/rights.md'). */
const RAW = import.meta.glob<string>('/content/**/*.md', { query: '?raw', import: 'default', eager: true });

/** Every content file, parsed, keyed like 'info/rights.md'. Problems are reported by the tests (and logged here). */
export const SECTIONS = new Map<string, Section>();
export const PROBLEMS: string[] = [];
for (const [path, text] of Object.entries(RAW)) {
  const name = path.replace(/^\/content\//, '');
  const { section, problems } = parse(text, `content/${name}`);
  SECTIONS.set(name, section);
  PROBLEMS.push(...problems);
}
if (PROBLEMS.length && import.meta.env.DEV)
  console.warn(`Content problems (run npm test):\n${PROBLEMS.join('\n')}`);

export const sectionFor = (file: ContentFile) => SECTIONS.get(file);

/** Event files: every .md in content/events/ except the ones starting with "_" (the template). */
export const isEventFile = (name: string) => /^events\/[^_/][^/]*\.md$/.test(name);

/** Every event with complete settings, soonest first, whether or not it's over. */
export const ALL_EVENTS: { event: SiteEvent; section: Section }[] = [...SECTIONS]
  .filter(([name]) => isEventFile(name))
  .flatMap(([, section]) => {
    const event = eventOf(section);
    return event ? [{ event, section }] : [];
  })
  .sort((a, b) => +a.event.starts - +b.event.starts || +a.event.ends - +b.event.ends);
