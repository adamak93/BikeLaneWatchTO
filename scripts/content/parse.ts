// content/*.md → typed data, at build time. The rules are explained for editors in CONTENT.md.
// Every problem is reported with the file and line, in plain English, so a typo fails the build
// (and CI) instead of quietly breaking the live page.
import type { List, ListItem, Paragraph, PhrasingContent, RootContent } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { frontmatterFromMarkdown } from 'mdast-util-frontmatter';
import { frontmatter } from 'micromark-extension-frontmatter';
import { parse as parseYaml } from 'yaml';
import type {
  Block,
  Contact,
  Content,
  Inline,
  InfoSection,
  TimelineEntry,
  WorkEntry,
} from '../../src/shared/content.ts';

export class ContentError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(`Content problems:\n${problems.map((p) => `  • ${p}`).join('\n')}`);
    this.problems = problems;
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Links editors may use: web pages, phone numbers, email, and sections of the info tab. */
const SAFE_LINK = /^(https:\/\/|tel:\+?[\d-]+$|mailto:[^\s@]+@[^\s@]+$|#info\/[\w-]+$)/;
/** #info/<id> anchors that other parts of the site link to. */
export const REQUIRED_ANCHORS = ['involved'];

interface Ctx {
  file: string;
  problems: string[];
}
const at = (ctx: Ctx, node: { position?: { start: { line: number } } } | undefined, msg: string) =>
  ctx.problems.push(
    `${ctx.file}${node?.position ? `, line ${node.position.start.line}` : ''}: ${msg}`,
  );

function split(markdown: string) {
  const tree = fromMarkdown(markdown, {
    extensions: [frontmatter(['yaml'])],
    mdastExtensions: [frontmatterFromMarkdown(['yaml'])],
  });
  const first = tree.children[0];
  const yaml = first?.type === 'yaml' ? first.value : '';
  const body = first?.type === 'yaml' ? tree.children.slice(1) : tree.children;
  return { yaml, body };
}

function readYaml(ctx: Ctx, yaml: string): Record<string, unknown> {
  try {
    const v: unknown = yaml ? parseYaml(yaml) : {};
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch (e) {
    at(
      ctx,
      undefined,
      `the settings at the top of the file aren't valid (${(e as Error).message.split('\n')[0]})`,
    );
    return {};
  }
  at(ctx, undefined, 'the settings at the top of the file should be "name: value" lines');
  return {};
}

const str = (v: unknown) => (v == null ? '' : String(v).trim());
export const plain = (c: Inline[]): string =>
  c.map((n) => (n.t === 'text' ? n.v : n.t === 'br' ? ' ' : plain(n.c))).join('');

// ───────── Inline text ─────────

function inline(ctx: Ctx, nodes: PhrasingContent[]): Inline[] {
  const out: Inline[] = [];
  for (const n of nodes) {
    switch (n.type) {
      case 'text':
        out.push({ t: 'text', v: n.value });
        break;
      case 'inlineCode':
        out.push({ t: 'text', v: n.value });
        break;
      case 'strong':
        out.push({ t: 'strong', c: inline(ctx, n.children) });
        break;
      case 'emphasis':
        out.push({ t: 'em', c: inline(ctx, n.children) });
        break;
      case 'break':
        out.push({ t: 'br' });
        break;
      case 'link':
        if (!SAFE_LINK.test(n.url)) {
          at(ctx, n, `the link "${n.url}" must start with https://, tel:, mailto: or #info/`);
        }
        out.push({ t: 'link', href: n.url, c: inline(ctx, n.children) });
        break;
      case 'html':
        at(
          ctx,
          n,
          "HTML isn't allowed. Use plain Markdown: **bold**, *italic*, [links](https://…)",
        );
        break;
      case 'image':
      case 'imageReference':
        at(ctx, n, "images aren't supported in content files");
        break;
      default:
        at(ctx, n, `"${n.type}" formatting isn't supported here`);
    }
  }
  return out;
}

const paragraphOf = (item: ListItem): Paragraph | null =>
  item.children.length === 1 && item.children[0]?.type === 'paragraph' ? item.children[0] : null;

/** Drops the ": " or " — " between a name or date and the text after it. */
function trimLead(c: Inline[]): Inline[] {
  const [head, ...rest] = c;
  if (head?.t !== 'text') return c;
  const v = head.v.replace(/^\s*[:\-–—]?\s*/, '');
  return v ? [{ t: 'text', v }, ...rest] : rest;
}

function trimTrail(c: Inline[]): Inline[] {
  const last = c[c.length - 1];
  if (last?.t !== 'text') return c;
  const v = last.v.replace(/\s+$/, '');
  return v ? [...c.slice(0, -1), { t: 'text', v }] : c.slice(0, -1);
}

const startsBold = (item: ListItem) => paragraphOf(item)?.children[0]?.type === 'strong';

// ───────── Lists: contacts, timeline, or plain ─────────

function contacts(ctx: Ctx, list: List): Contact[] {
  return list.children.flatMap((item, i) => {
    const p = paragraphOf(item);
    const c = p ? inline(ctx, p.children) : [];
    const [name, last] = [c[0], c[c.length - 1]];
    if (name?.t !== 'strong' || last?.t !== 'link' || c.length < 2) {
      at(
        ctx,
        item,
        `contact ${i + 1} should look like: - **Name**: what they do [416-555-0100](tel:+14165550100)`,
      );
      return [];
    }
    return [
      {
        name: name.c,
        description: trimTrail(trimLead(c.slice(1, -1))),
        link: { href: last.href, label: plain(last.c) },
      },
    ];
  });
}

function timeline(ctx: Ctx, list: List): TimelineEntry[] {
  return list.children.flatMap((item, i) => {
    const p = paragraphOf(item);
    const c = p ? inline(ctx, p.children) : [];
    const date = c[0];
    if (date?.t !== 'strong') {
      at(
        ctx,
        item,
        `timeline entry ${i + 1} should start with a bold date, like: 1. **Oct 13, 2026** What happened`,
      );
      return [];
    }
    if (!c.some((n) => n.t === 'link' && n.href.startsWith('https://'))) {
      at(
        ctx,
        item,
        `timeline entry ${i + 1} ("${plain(date.c)}") needs a source link, like [CBC](https://…)`,
      );
    }
    return [{ date: plain(date.c), c: trimLead(c.slice(1)) }];
  });
}

function list(ctx: Ctx, l: List): Block {
  const items = l.children;
  // An ordered list whose items start with a bold date is a timeline.
  if (l.ordered && items.length && items.every(startsBold))
    return { t: 'timeline', items: timeline(ctx, l) };
  // A bulleted list where items start with a bold name and end with a link is a contact list.
  const lastIsLink = (item: ListItem) => paragraphOf(item)?.children.at(-1)?.type === 'link';
  if (!l.ordered && items.some((it) => startsBold(it) && lastIsLink(it))) {
    return { t: 'contacts', items: contacts(ctx, l) };
  }
  return {
    t: 'list',
    ordered: !!l.ordered,
    items: items.map((item) => {
      const p = paragraphOf(item);
      if (!p) at(ctx, item, 'list items should be a single paragraph each (no nested lists)');
      return p ? inline(ctx, p.children) : [];
    }),
  };
}

// ───────── Blocks ─────────

function blocks(ctx: Ctx, nodes: RootContent[], accordion: boolean): Block[] {
  const out: Block[] = [];
  let acc: Extract<Block, { t: 'accordion' }> | null = null;
  const push = (b: Block) => {
    const open = acc?.items[acc.items.length - 1];
    if (open) open.body.push(b);
    else out.push(b);
  };
  for (const n of nodes) {
    if (n.type === 'heading' && n.depth === 3) {
      const title = inline(ctx, n.children);
      if (accordion) {
        if (!acc) out.push((acc = { t: 'accordion', items: [] }));
        acc.items.push({ title, body: [] });
      } else {
        out.push({ t: 'heading', c: title });
      }
      continue;
    }
    switch (n.type) {
      case 'paragraph':
        push({ t: 'p', c: inline(ctx, n.children) });
        break;
      case 'list':
        push(list(ctx, n));
        break;
      case 'blockquote':
        push({ t: 'callout', c: blocks(ctx, n.children, false) });
        break;
      case 'heading':
        at(
          ctx,
          n,
          `use ### for headings inside a section (the section's own title goes at the top as "title:")`,
        );
        break;
      case 'html':
        at(
          ctx,
          n,
          "HTML isn't allowed. Use plain Markdown: **bold**, *italic*, [links](https://…)",
        );
        break;
      case 'thematicBreak':
        break;
      default:
        at(ctx, n, `"${n.type}" isn't supported in content files`);
    }
  }
  return out;
}

// ───────── Files ─────────

export function parseInfo(name: string, markdown: string, problems: string[]): InfoSection {
  const ctx = { file: `content/info/${name}.md`, problems };
  const { yaml, body } = split(markdown);
  const fm = readYaml(ctx, yaml);
  const { title, id, updated, accordion, ...rest } = fm;
  const section: InfoSection = {
    name,
    title: str(title),
    id: str(id) || name,
    updated: str(updated) || null,
    blocks: blocks(ctx, body, accordion === true),
    meta: Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, str(v)])),
  };
  if (section.updated && !DATE.test(section.updated)) {
    at(ctx, undefined, `"updated" must be a date like 2026-10-27 (got "${section.updated}")`);
  }
  if (!/^[a-z0-9-]+$/.test(section.id))
    at(ctx, undefined, `"id" may only use lowercase letters, numbers and dashes`);
  return section;
}

export function parseWork(name: string, markdown: string, problems: string[]): WorkEntry | null {
  const ctx = { file: `content/works/${name}.md`, problems };
  const { yaml, body } = split(markdown);
  const fm = readYaml(ctx, yaml);
  const need = (k: string) => {
    const v = str(fm[k]);
    if (!v) at(ctx, undefined, `"${k}" is missing from the top of the file`);
    return v;
  };
  const [street, from, to, source, link, start, confirmed] = [
    'street',
    'from',
    'to',
    'source',
    'link',
    'start',
    'confirmed',
  ].map(need) as [string, string, string, string, string, string, string];
  const end = str(fm.end) || null;
  if (source && source !== 'mto' && source !== 'organizers') {
    at(ctx, undefined, `"source" must be mto or organizers (got "${source}")`);
  }
  if (link && !link.startsWith('https://'))
    at(ctx, undefined, `"link" must be a web address starting with https://`);
  for (const [k, v] of [
    ['start', start],
    ['end', end],
    ['confirmed', confirmed],
  ] as const) {
    if (v && !DATE.test(v))
      at(ctx, undefined, `"${k}" must be a date like 2026-10-27 (got "${v}")`);
  }
  if (end && start && end < start)
    at(ctx, undefined, `"end" (${end}) is before "start" (${start})`);
  const details = body
    .flatMap((n) => (n.type === 'paragraph' ? [plain(inline(ctx, n.children))] : []))
    .join('\n\n');
  return {
    name,
    street,
    from,
    to,
    title: str(fm.title) || `${street}: ${from} to ${to}`,
    details,
    source: source as WorkEntry['source'],
    link,
    start,
    end,
    confirmed,
  };
}

/** Parses every content file. Throws a ContentError listing all problems, if there are any. */
export function parseAll(files: {
  info: Record<string, string>;
  works: Record<string, string>;
}): Content {
  const problems: string[] = [];
  const info = Object.fromEntries(
    Object.entries(files.info).map(([name, md]) => [name, parseInfo(name, md, problems)]),
  );
  const works = Object.entries(files.works).flatMap(
    ([name, md]) => parseWork(name, md, problems) ?? [],
  );

  const ids = new Map<string, string>();
  for (const s of Object.values(info)) {
    const other = ids.get(s.id);
    if (other)
      problems.push(`content/info/${s.name}.md: id "${s.id}" is already used by ${other}.md`);
    ids.set(s.id, s.name);
  }
  for (const a of REQUIRED_ANCHORS) {
    if (!ids.has(a))
      problems.push(`content/info: no section has id "${a}", but other pages link to #info/${a}`);
  }
  if (problems.length) throw new ContentError(problems);
  return { info, works };
}
