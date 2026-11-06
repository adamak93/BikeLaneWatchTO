/* content/*.md → sections. Pure functions (no DOM, no React), so the tests run the same parser over
 * every file and fail with the file and line when something breaks a rule.
 *
 * Only the small Markdown subset in CONTENT.md is understood. Links are limited to https:, tel:,
 * mailto: and links within this site (#…). The result is a tree of plain objects that
 * src/components/content/ turns into React elements, so nothing from a content file is ever inserted as HTML.
 *
 *   const { section, problems } = parse(markdownText, 'content/info/privacy.md');
 */

// ───────── The tree ─────────

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'strong'; c: Inline[] }
  | { t: 'em'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] };

export type Block =
  | { t: 'p'; c: Inline[] }
  | { t: 'heading'; c: Inline[] }
  | { t: 'callout'; c: Block[] }
  | { t: 'list'; ordered: boolean; items: Inline[][] }
  | { t: 'timeline'; items: { date: string; c: Inline[] }[] }
  | { t: 'contacts'; items: { name: Inline[]; description: Inline[]; link: { href: string; label: string } }[] }
  | { t: 'accordion'; items: { title: Inline[]; body: Block[] }[] };

export interface Section {
  /** 'content/info/privacy.md' */
  file: string;
  title: string;
  /** The section's anchor, for links like /info#privacy */
  id: string;
  /** YYYY-MM-DD: shown as "Last reviewed" */
  updated: string | null;
  /** Every other setting at the top of the file (eyebrow, phone, starts, place…) */
  meta: Record<string, string>;
  blocks: Block[];
}

type Report = (line: number, msg: string) => void;

export const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_LINK = /^(https:\/\/\S+$|tel:\+?[\d-]+$|mailto:[^\s@]+@[^\s@]+$|#[\w-]+(\/[\w-]+)?$)/;
const LIST_ITEM = /^(?:([-*])|(\d+)\.)\s+(.*)$/;

// ───────── Parsing ─────────

/** Parses one content file. Problems are collected, not thrown, so one bad line doesn't blank a page. */
export function parse(markdown: string, file: string): { section: Section; problems: string[] } {
  const problems: string[] = [];
  const at: Report = (line, msg) => problems.push(`${file}${line ? `, line ${line}` : ''}: ${msg}`);
  // Drop the byte-order mark some editors add, and Windows line endings.
  const lines = markdown.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');

  const meta: Record<string, string> = {};
  let start = 0;
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
    if (end < 0) at(1, 'the settings at the top need a closing --- line');
    else {
      for (let i = 1; i < end; i++) {
        if (!lines[i]!.trim()) continue;
        const m = lines[i]!.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
        if (!m) {
          at(i + 1, 'the settings at the top should be "name: value" lines');
          continue;
        }
        meta[m[1]!] = m[2]!.trim().replace(/^(['"])(.*)\1$/, '$2');
      }
      start = end + 1;
    }
  }

  const { title = '', id = '', updated = '', accordion, ...rest } = meta;
  const section: Section = {
    file,
    title,
    id,
    updated: updated || null,
    meta: rest,
    blocks: blocks(lines.slice(start), start + 1, accordion === 'true', at),
  };
  if (section.updated && !DATE.test(section.updated))
    at(0, `"updated" must be a date like 2026-10-27 (got "${section.updated}")`);
  if (id && !/^[a-z0-9-]+$/.test(id)) at(0, '"id" may only use lowercase letters, numbers and dashes');
  if (title && !id) at(0, 'a section with a "title" needs an "id" too, so other pages can link to it');
  return { section, problems: [...new Set(problems)] };
}

/** Splits lines into blocks: paragraphs, ### headings, lists and > callouts. `first` is the file line of lines[0]. */
function blocks(lines: string[], first: number, accordion: boolean, at: Report): Block[] {
  const out: Block[] = [];
  let acc: Extract<Block, { t: 'accordion' }> | null = null; // the accordion being filled, in files with `accordion: true`
  const push = (b: Block) => {
    const open = acc?.items[acc.items.length - 1];
    if (open) open.body.push(b);
    else out.push(b);
  };
  let i = 0;
  const lineNo = () => first + i;
  const isBlockStart = (l: string) => /^(#|>|\s*([-*]|\d+\.)\s)/.test(l) || /^\s*<\/?[a-z]/i.test(l);

  while (i < lines.length) {
    const t = lines[i]!.trim();
    if (!t || /^(-{3,}|\*{3,})$/.test(t)) {
      i++;
      continue;
    }

    if (/^#{1,6}\s/.test(t)) {
      const level = t.match(/^#+/)![0].length;
      if (level !== 3)
        at(lineNo(), 'use ### for headings inside a section (the section\'s own title goes at the top as "title:")');
      const title = inline(t.replace(/^#+\s*/, ''), lineNo(), at);
      if (accordion) {
        if (!acc) out.push((acc = { t: 'accordion', items: [] }));
        acc.items.push({ title, body: [] });
      } else {
        out.push({ t: 'heading', c: title });
      }
      i++;
      continue;
    }

    if (t.startsWith('>')) {
      const startLine = lineNo();
      const inner: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('>'))
        inner.push(lines[i++]!.trim().replace(/^>\s?/, ''));
      push({ t: 'callout', c: blocks(inner, startLine, false, at) });
      continue;
    }

    if (LIST_ITEM.test(t)) {
      const ordered = !!t.match(LIST_ITEM)![2];
      const items: { line: number; text: string }[] = [];
      while (i < lines.length) {
        const l = lines[i]!;
        if (!l.trim()) break;
        const m = l.trim().match(LIST_ITEM);
        if (m && /^\s{2,}/.test(l)) {
          at(lineNo(), "nested lists aren't supported: put each item on its own line, starting at the left edge");
          i++;
          continue;
        }
        if (m) {
          if (!!m[2] !== ordered) break; // a different kind of list starts here
          items.push({ line: lineNo(), text: m[3]! });
        } else if (isBlockStart(l)) break;
        else items[items.length - 1]!.text += ` ${l.trim()}`; // a long item wrapped onto the next line
        i++;
      }
      push(list(items.map((it) => ({ line: it.line, c: inline(it.text, it.line, at) })), ordered, at));
      continue;
    }

    if (/^<\/?[a-z]/i.test(t))
      at(lineNo(), "HTML isn't allowed. Use plain Markdown: **bold**, *italic*, [links](https://…)");
    const startLine = lineNo();
    const text: string[] = [];
    while (i < lines.length && lines[i]!.trim() && (text.length === 0 || !isBlockStart(lines[i]!)))
      text.push(lines[i++]!.trim());
    push({ t: 'p', c: inline(text.join(' '), startLine, at) });
  }
  return out;
}

/** Inline text: **bold**, *italic*, [links](…) and \-escapes. */
function inline(src: string, line: number, at: Report): Inline[] {
  const out: Inline[] = [];
  let buf = '';
  const flush = () => {
    if (buf) out.push({ t: 'text', v: buf });
    buf = '';
  };
  let k = 0;
  while (k < src.length) {
    const c = src[k]!;
    if (c === '\\' && k + 1 < src.length && /[\\*_[\]()#>`-]/.test(src[k + 1]!)) {
      buf += src[k + 1];
      k += 2;
      continue;
    }
    if (src.startsWith('**', k)) {
      const end = src.indexOf('**', k + 2);
      if (end > k + 2) {
        flush();
        out.push({ t: 'strong', c: inline(src.slice(k + 2, end), line, at) });
        k = end + 2;
        continue;
      }
    }
    if (c === '*' && src[k + 1] !== '*' && src[k + 1] !== ' ') {
      let end = k + 1;
      while ((end = src.indexOf('*', end)) > 0 && src[end + 1] === '*') end += 2;
      if (end > k + 1) {
        flush();
        out.push({ t: 'em', c: inline(src.slice(k + 1, end), line, at) });
        k = end + 1;
        continue;
      }
    }
    if (c === '!' && src[k + 1] === '[') at(line, "images aren't supported in content files");
    if (c === '[') {
      const close = matching(src, k, '[', ']');
      if (close > 0 && src[close + 1] === '(') {
        const end = matching(src, close + 1, '(', ')');
        if (end > 0) {
          const href = src.slice(close + 2, end).trim();
          if (!SAFE_LINK.test(href))
            at(line, `the link "${href}" must start with https://, tel:, mailto: or # (a section of this site)`);
          flush();
          out.push({ t: 'link', href, c: inline(src.slice(k + 1, close), line, at) });
          k = end + 1;
          continue;
        }
      }
    }
    if (c === '<' && /^<\/?[a-z]/i.test(src.slice(k)))
      at(line, "HTML isn't allowed. Use plain Markdown: **bold**, *italic*, [links](https://…)");
    buf += c;
    k++;
  }
  flush();
  return out;
}

function matching(src: string, from: number, open: string, close: string) {
  let depth = 0;
  for (let k = from; k < src.length; k++) {
    if (src[k] === '\\') {
      k++;
      continue;
    }
    if (src[k] === open) depth++;
    else if (src[k] === close && --depth === 0) return k;
  }
  return -1;
}

/** The text without formatting. */
export const plain = (c: Inline[]): string => c.map((n) => (n.t === 'text' ? n.v : plain(n.c))).join('');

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

/** A list is a timeline, a contact list or a plain list, depending on how its items are written. */
function list(items: { line: number; c: Inline[] }[], ordered: boolean, at: Report): Block {
  const startsBold = (it: { c: Inline[] }) => it.c[0]?.t === 'strong';
  const endsWithLink = (it: { c: Inline[] }) => it.c[it.c.length - 1]?.t === 'link';
  const childrenOf = (n: Inline | undefined) => (n && n.t !== 'text' ? n.c : []);

  // An ordered list whose items start with a bold date is a timeline.
  if (ordered && items.every(startsBold)) {
    return {
      t: 'timeline',
      items: items.map((it, n) => {
        const date = plain(childrenOf(it.c[0]));
        if (!it.c.some((x) => x.t === 'link' && x.href.startsWith('https://')))
          at(it.line, `timeline entry ${n + 1} ("${date}") needs a source link, like [CBC](https://…)`);
        return { date, c: trimLead(it.c.slice(1)) };
      }),
    };
  }
  // A bulleted list where items start with a bold name and end with a link is a contact list.
  if (!ordered && items.some((it) => startsBold(it) && endsWithLink(it))) {
    return {
      t: 'contacts',
      items: items.flatMap((it, n) => {
        const link = it.c[it.c.length - 1];
        if (!startsBold(it) || link?.t !== 'link' || it.c.length < 2) {
          at(it.line, `contact ${n + 1} should look like: - **Name**: what they do [416-555-0100](tel:+14165550100)`);
          return [];
        }
        return [
          {
            name: childrenOf(it.c[0]),
            description: trimTrail(trimLead(it.c.slice(1, -1))),
            link: { href: link.href, label: plain(link.c) },
          },
        ];
      }),
    };
  }
  return { t: 'list', ordered, items: items.map((it) => it.c) };
}
