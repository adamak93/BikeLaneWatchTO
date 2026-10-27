// The shapes content/*.md files become at build time (scripts/content/parse.ts). The app renders them
// as React elements; nothing from Markdown is ever inserted as raw HTML.

/** Inline text: the small subset of Markdown editors can use. */
export type Inline =
  | { t: 'text'; v: string }
  | { t: 'strong' | 'em'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] }
  | { t: 'br' };

export interface Contact {
  name: Inline[];
  description: Inline[];
  link: { href: string; label: string };
}

export interface TimelineEntry {
  date: string;
  c: Inline[];
}

export type Block =
  | { t: 'p'; c: Inline[] }
  /** `> text`: a highlighted warning box. */
  | { t: 'callout'; c: Block[] }
  /** `- **Name**: what they do [label](href)` on every item. */
  | { t: 'contacts'; items: Contact[] }
  /** `1. **Date** what happened [Source](https://…)` on every item. */
  | { t: 'timeline'; items: TimelineEntry[] }
  | { t: 'list'; ordered: boolean; items: Inline[][] }
  /** `### Heading` (a group heading, e.g. "Volunteer"). */
  | { t: 'heading'; c: Inline[] }
  /** `### Heading` sections in a file with `accordion: true`. */
  | { t: 'accordion'; items: { title: Inline[]; body: Block[] }[] };

export interface InfoSection {
  /** The file name without .md, e.g. "legal-help". */
  name: string;
  /** Section heading. Empty for sections shown without one (e.g. the disclaimer). */
  title: string;
  /** Anchor for #info/<id> links. */
  id: string;
  /** "Last reviewed" date (YYYY-MM-DD), shown on the page. */
  updated: string | null;
  blocks: Block[];
  /** Other values from the top of the file (e.g. the emergency number). */
  meta: Record<string, string>;
}

/** A hand-entered removal stretch (content/works/*.md). */
export interface WorkEntry {
  name: string;
  street: string;
  from: string;
  to: string;
  title: string;
  details: string;
  source: 'mto' | 'organizers';
  link: string;
  start: string;
  end: string | null;
  /** When someone last confirmed this entry is still accurate (YYYY-MM-DD). */
  confirmed: string;
}

export interface Content {
  info: Record<string, InfoSection>;
  works: WorkEntry[];
}
