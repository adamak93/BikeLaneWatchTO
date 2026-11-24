/* What the content parser produces: a section (one .md file) made of blocks, made of inline nodes. */
import type { Layout } from './layouts'

/** Text inside a paragraph, heading or list item. */
export type Inline =
  | { t: 'text'; v: string }
  | { t: 'strong'; c: Inline[] }
  | { t: 'em'; c: Inline[] }
  /** href is checked against SAFE_LINK while parsing; unsafe ones are reported, not dropped. */
  | { t: 'link'; href: string; c: Inline[] }

export interface Contact {
  name: Inline[]
  description: Inline[]
  link: { href: string; label: string }
}

export type Block =
  | { t: 'p'; c: Inline[] }
  /** A ### heading. */
  | { t: 'heading'; c: Inline[] }
  /** Lines starting with >. */
  | { t: 'callout'; c: Block[] }
  | { t: 'list'; ordered: boolean; items: Inline[][] }
  /** A numbered list in a `layout: timeline` file: each item starts with a bold date. */
  | { t: 'timeline'; items: { date: string; c: Inline[] }[] }
  /** A bulleted list of "**Name**: what they do [label](link)". */
  | { t: 'contacts'; items: Contact[] }
  /** In files with `layout: accordion`, each ### and what follows it, as a collapsible item. */
  | { t: 'accordion'; items: { title: Inline[]; body: Block[] }[] }

/** One content file. */
export interface Section {
  /** Where it came from, for problem messages: "content/info/08-privacy.section.md". */
  file: string
  title: string
  /** The anchor other pages link to (#info/<id>). */
  id: string
  /** YYYY-MM-DD it was last reviewed, if set. */
  updated: string | null
  /** How it's shown, from its `layout:` setting ('section' if that's missing or wrong, which is reported). */
  layout: Layout
  /** The other settings at the top of the file (eyebrow, phone, image, starts…), as written. */
  meta: Record<string, string>
  blocks: Block[]
}

export interface ParseResult {
  section: Section
  /** "file, line N: what's wrong", for the checks and the console. Empty when the file follows CONTENT.md. */
  problems: string[]
}
