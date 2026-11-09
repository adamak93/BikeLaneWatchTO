/* content/*.md → sections → HTML. Pure functions (no DOM, no network), so tools/check.mjs runs the
 * same parser over every file and fails with the file and line when something breaks a rule.
 *
 * Only the small Markdown subset in CONTENT.md is understood, the same one v2 uses, so these files
 * move to v2 unchanged. Every piece of text is escaped, and links are limited to https:, tel:,
 * mailto: and links within this site (#…). Nothing from a content file is ever inserted as raw HTML.
 *
 *   const { section, problems } = parse(markdownText, 'content/info/privacy.md');
 *   el.innerHTML = render(section, 'section');   // or 'hero', 'emergency', 'boxed'
 */
import { esc, BOX, TZ, torontoToDate } from '../shared/core.js';
import { pathFromHash } from '../lib/paths.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_LINK = /^(https:\/\/\S+$|tel:\+?[\d-]+$|mailto:[^\s@]+@[^\s@]+$|#[\w-]+(\/[\w-]+)?$)/;
const LIST_ITEM = /^(?:([-*])|(\d+)\.)\s+(.*)$/;

// ───────── Parsing ─────────

/** Parses one content file. Problems are collected, not thrown, so one bad line doesn't blank a page. */
export function parse(markdown, file) {
  const problems = [];
  const at = (line, msg) => problems.push(`${file}${line ? `, line ${line}` : ''}: ${msg}`);
  const lines = markdown.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');

  let meta = {};
  let start = 0;
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
    if (end < 0) at(1, 'the settings at the top need a closing --- line');
    else {
      meta = settings(lines, end, at);
      start = end + 1;
    }
  }

  const { title = '', id = '', updated = '', accordion, ...rest } = meta;
  const section = {
    file, title, id, updated: updated || null, meta: rest,
    blocks: blocks(lines.slice(start), start + 1, accordion === 'true', at),
  };
  if (section.updated && !DATE.test(section.updated)) at(0, `"updated" must be a date like 2026-10-27 (got "${section.updated}")`);
  if (id && !/^[a-z0-9-]+$/.test(id)) at(0, '"id" may only use lowercase letters, numbers and dashes');
  if (title && !id) at(0, 'a section with a "title" needs an "id" too, so other pages can link to it');
  return { section, problems: [...new Set(problems)] };
}

/**
 * The settings between the --- lines (lines[1] to lines[end - 1]), as name → string.
 *
 * People write plain `name: value` lines. The CMS (Pages CMS, see CMS.md) saves the same settings as
 * YAML, which can also wrap a long value onto indented lines, put it in "double" or 'single' quotes,
 * write a value with line breaks as a `|` block, and write an empty value as `null`. All of those
 * are read here, so a file reads the same whichever way it was last saved. The rules that keep
 * hand-written values readable as YAML are checked too: the CMS can't open a file that breaks them.
 */
function settings(lines, end, at) {
  const meta = {};
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const m = line.match(/^([A-Za-z_][\w-]*):(?:\s+(.*))?$/);
    if (!m) { at(i + 1, /^\s/.test(line) ? 'this line is indented, but there\'s no setting above it to continue' : 'the settings at the top should be "name: value" lines'); continue; }
    const [, name, first = ''] = m;
    const more = []; // a value wrapped onto the following, indented lines (blank lines inside it count)
    while (i + 1 < end && (/^\s+\S/.test(lines[i + 1]) || (!lines[i + 1].trim() && /^\s+\S/.test(lines.slice(i + 2, end).find((l) => l.trim()) || '')))) more.push(lines[++i]);
    meta[name] = settingValue(first.trim(), more, (msg) => at(i + 1 - more.length, `"${name}": ${msg}`));
  }
  return meta;
}

/**
 * A .yml file that's a list of records, like content/map/lanes.yml:
 *   - street: Bloor St W
 *     from: Royal York Rd
 * Each record reads like a file's settings (same values, same rules). `[]` is an empty list.
 * Returns { records: [{ line, ...settings }], problems }.
 */
export function parseRecords(text, file) {
  const problems = [];
  const lines = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  const records = [];
  let item = null; // { line, body: ['', ...lines] }: settings() reads body[1] onwards
  const flush = () => { if (item) records.push({ line: item.line, ...settings(item.body, item.body.length, (l, msg) => problems.push(`${file}, line ${item.line + l - 2}: ${msg}`)) }); }; // body[1] is the "- " line
  lines.forEach((l, i) => {
    if (!l.trim() || /^\s*#/.test(l) || (!records.length && !item && l.trim() === '[]')) return;
    const m = l.match(/^-(?:\s+(.*))?$/);
    if (m) { flush(); item = { line: i + 1, body: ['', ...(m[1] ? [m[1]] : [])] }; return; }
    if (item && /^\s{2}/.test(l)) { item.body.push(l.slice(2)); return; }
    problems.push(`${file}, line ${i + 1}: each entry starts with "- " and its other lines are indented by two spaces`);
  });
  flush();
  return { records, problems };
}

/** One setting's value: `first` is what follows "name:", `more` the indented lines after it. */
function settingValue(first, more, problem) {
  const block = first.match(/^([|>])[-+]?$/);
  if (block) { // | keeps the line breaks; > joins lines with spaces, like a paragraph
    const indent = Math.min(...more.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length));
    const body = more.map((l) => l.slice(indent).trimEnd());
    return (block[1] === '|' ? body.join('\n') : fold(body)).trim();
  }
  const text = fold([first, ...more.map((l) => l.trim())]);
  if (text.startsWith('"')) {
    if (!/[^\\]"$|^""$/.test(text)) { problem('the value starts with " but doesn\'t end with one'); return text.slice(1); }
    const ESC = { n: '\n', t: '\t', '"': '"', '\\': '\\', '/': '/', ' ': ' ' };
    return text.slice(1, -1).replace(/\\(u[0-9a-fA-F]{4}|.)/g, (s, c) => (c.length > 1 ? String.fromCharCode(parseInt(c.slice(1), 16)) : ESC[c] ?? s));
  }
  if (text.startsWith("'")) {
    if (!text.endsWith("'") || text.length < 2) { problem("the value starts with ' but doesn't end with one"); return text.slice(1); }
    return text.slice(1, -1).replace(/''/g, "'");
  }
  if (/^(null|~)?$/.test(text)) return '';
  // Plain values that YAML (and so the CMS) would read differently, or not at all.
  if (/:\s/.test(text) || text.endsWith(':')) problem(`a colon followed by a space can't go in a plain value. Put the whole value in "double quotes"`);
  else if (/\s#/.test(text)) problem(`a space followed by # starts a comment, so everything after it would be cut off. Put the whole value in "double quotes"`);
  else if (/^([&*!%@`{[\]|>]|[-?:](\s|$))/.test(text)) problem(`a value can't start with "${text[0]}". Put the whole value in "double quotes"`);
  return text;
}

/** YAML line folding: lines joined with spaces, and an empty line is a line break. */
const fold = (parts) => parts.reduce((s, p, k) => (k === 0 ? p : p === '' ? `${s}\n` : s.endsWith('\n') || s === '' ? s + p : `${s} ${p}`), '');

/** Splits lines into blocks: paragraphs, ### headings, lists and > callouts. `first` is the file line of lines[0]. */
function blocks(lines, first, accordion, at) {
  const out = [];
  let acc = null; // the accordion being filled, in files with `accordion: true`
  const push = (b) => { const open = acc?.items[acc.items.length - 1]; if (open) open.body.push(b); else out.push(b); };
  let i = 0;
  const lineNo = () => first + i;
  const isBlockStart = (l) => /^(#|>|\s*([-*]|\d+\.)\s)/.test(l) || /^\s*<\/?[a-z]/i.test(l);

  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (!t || /^(-{3,}|\*{3,})$/.test(t)) { i++; continue; }

    if (/^#{1,6}\s/.test(t)) {
      const level = t.match(/^#+/)[0].length;
      if (level !== 3) at(lineNo(), 'use ### for headings inside a section (the section\'s own title goes at the top as "title:")');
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
      const inner = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) inner.push(lines[i++].trim().replace(/^>\s?/, ''));
      push({ t: 'callout', c: blocks(inner, startLine, false, at) });
      continue;
    }

    if (LIST_ITEM.test(t)) {
      const ordered = !!t.match(LIST_ITEM)[2];
      const items = [];
      while (i < lines.length) {
        const l = lines[i];
        if (!l.trim()) break;
        const m = l.trim().match(LIST_ITEM);
        if (m && /^\s{2,}/.test(l)) { at(lineNo(), 'nested lists aren\'t supported: put each item on its own line, starting at the left edge'); i++; continue; }
        if (m) {
          if (!!m[2] !== ordered) break; // a different kind of list starts here
          items.push({ line: lineNo(), text: m[3] });
        } else if (isBlockStart(l)) break;
        else items[items.length - 1].text += ` ${l.trim()}`; // a long item wrapped onto the next line
        i++;
      }
      push(list(items.map((it) => ({ line: it.line, c: inline(it.text, it.line, at) })), ordered, at));
      continue;
    }

    if (/^<\/?[a-z]/i.test(t)) at(lineNo(), 'HTML isn\'t allowed. Use plain Markdown: **bold**, *italic*, [links](https://…)');
    const startLine = lineNo();
    const text = [];
    while (i < lines.length && lines[i].trim() && (text.length === 0 || !isBlockStart(lines[i]))) text.push(lines[i++].trim());
    push({ t: 'p', c: inline(text.join(' '), startLine, at) });
  }
  return out;
}

/** Inline text: **bold**, *italic*, [links](…) and \-escapes. Returns a list of nodes. */
function inline(src, line, at) {
  const out = [];
  let buf = '';
  const flush = () => { if (buf) out.push({ t: 'text', v: buf }); buf = ''; };
  let k = 0;
  while (k < src.length) {
    const c = src[k];
    if (c === '\\' && k + 1 < src.length && /[\\*_[\]()#>`-]/.test(src[k + 1])) { buf += src[k + 1]; k += 2; continue; }
    if (src.startsWith('**', k)) {
      const end = src.indexOf('**', k + 2);
      if (end > k + 2) { flush(); out.push({ t: 'strong', c: inline(src.slice(k + 2, end), line, at) }); k = end + 2; continue; }
    }
    if (c === '*' && src[k + 1] !== '*' && src[k + 1] !== ' ') {
      let end = k + 1;
      while ((end = src.indexOf('*', end)) > 0 && src[end + 1] === '*') end += 2;
      if (end > k + 1) { flush(); out.push({ t: 'em', c: inline(src.slice(k + 1, end), line, at) }); k = end + 1; continue; }
    }
    if (c === '!' && src[k + 1] === '[') at(line, 'images aren\'t supported in content files');
    if (c === '[') {
      const close = matching(src, k, '[', ']');
      if (close > 0 && src[close + 1] === '(') {
        const end = matching(src, close + 1, '(', ')');
        if (end > 0) {
          const href = src.slice(close + 2, end).trim();
          if (!SAFE_LINK.test(href)) at(line, `the link "${href}" must start with https://, tel:, mailto: or # (a section of this site)`);
          flush();
          out.push({ t: 'link', href, c: inline(src.slice(k + 1, close), line, at) });
          k = end + 1;
          continue;
        }
      }
    }
    if (c === '<' && /^<\/?[a-z]/i.test(src.slice(k))) at(line, 'HTML isn\'t allowed. Use plain Markdown: **bold**, *italic*, [links](https://…)');
    buf += c;
    k++;
  }
  flush();
  return out;
}

function matching(src, from, open, close) {
  let depth = 0;
  for (let k = from; k < src.length; k++) {
    if (src[k] === '\\') { k++; continue; }
    if (src[k] === open) depth++;
    else if (src[k] === close && --depth === 0) return k;
  }
  return -1;
}

export const plain = (c) => c.map((n) => (n.t === 'text' ? n.v : n.t === 'br' ? ' ' : plain(n.c))).join('');

/** Drops the ": " or " — " between a name or date and the text after it. */
function trimLead(c) {
  const [head, ...rest] = c;
  if (head?.t !== 'text') return c;
  const v = head.v.replace(/^\s*[:\-–—]?\s*/, '');
  return v ? [{ t: 'text', v }, ...rest] : rest;
}
function trimTrail(c) {
  const last = c[c.length - 1];
  if (last?.t !== 'text') return c;
  const v = last.v.replace(/\s+$/, '');
  return v ? [...c.slice(0, -1), { t: 'text', v }] : c.slice(0, -1);
}

/** A list is a timeline, a contact list or a plain list, depending on how its items are written. */
function list(items, ordered, at) {
  const startsBold = (it) => it.c[0]?.t === 'strong';
  const endsWithLink = (it) => it.c[it.c.length - 1]?.t === 'link';

  // An ordered list whose items start with a bold date is a timeline.
  if (ordered && items.every(startsBold)) {
    return {
      t: 'timeline',
      items: items.map((it, n) => {
        if (!it.c.some((x) => x.t === 'link' && x.href.startsWith('https://'))) {
          at(it.line, `timeline entry ${n + 1} ("${plain(it.c[0].c)}") needs a source link, like [CBC](https://…)`);
        }
        return { date: plain(it.c[0].c), c: trimLead(it.c.slice(1)) };
      }),
    };
  }
  // A bulleted list where items start with a bold name and end with a link is a contact list.
  if (!ordered && items.some((it) => startsBold(it) && endsWithLink(it))) {
    return {
      t: 'contacts',
      items: items.flatMap((it, n) => {
        if (!startsBold(it) || !endsWithLink(it) || it.c.length < 2) {
          at(it.line, `contact ${n + 1} should look like: - **Name**: what they do [416-555-0100](tel:+14165550100)`);
          return [];
        }
        const link = it.c[it.c.length - 1];
        return [{ name: it.c[0].c, description: trimTrail(trimLead(it.c.slice(1, -1))), link: { href: link.href, label: plain(link.c) } }];
      }),
    };
  }
  return { t: 'list', ordered, items: items.map((it) => it.c) };
}

// ───────── Rendering ─────────

const isExternal = (href) => /^https:/.test(href);
// Content files link to sections as #info/removals (v2's form); the page itself uses paths like /info#removals.
const linkAttrs = (href) => `href="${esc((href.startsWith('#') && pathFromHash(href)) || href)}"${isExternal(href) ? ' target="_blank" rel="noopener"' : ''}`;

export function renderInline(c) {
  return c.map((n) => {
    switch (n.t) {
      case 'text': return esc(n.v);
      case 'strong': return `<strong>${renderInline(n.c)}</strong>`;
      case 'em': return `<em>${renderInline(n.c)}</em>`;
      case 'br': return '<br>';
      case 'link': return `<a ${linkAttrs(n.href)}>${renderInline(n.c)}</a>`;
      default: return '';
    }
  }).join('');
}

/** A plain list where every item is just a link: shown as a row of buttons in the hero layout. */
const isButtonRow = (b) => b.t === 'list' && b.items.every((it) => it.length === 1 && it[0].t === 'link');

export function renderBlocks(blocks, { buttons = false } = {}) {
  return blocks.map((b) => {
    switch (b.t) {
      case 'p': return `<p>${renderInline(b.c)}</p>`;
      case 'heading': return `<h3 class="res-group">${renderInline(b.c)}</h3>`;
      case 'callout': return `<div class="warn small">${renderBlocks(b.c)}</div>`;
      case 'contacts':
        return `<ul class="res">${b.items.map((it) => `<li><div><strong>${renderInline(it.name)}</strong>${it.description.length ? `<span>${renderInline(it.description)}</span>` : ''}</div><a ${linkAttrs(it.link.href)}>${esc(it.link.label)}</a></li>`).join('')}</ul>`;
      case 'timeline':
        return `<ol class="timeline">${b.items.map((it) => `<li><b>${esc(it.date)}</b><p>${renderInline(it.c)}</p></li>`).join('')}</ol>`;
      case 'list':
        if (buttons && isButtonRow(b)) {
          return `<div class="cta">${b.items.map(([l], n) => `<a class="btn ${n ? 'btn-ghost' : 'btn-lane'}" ${linkAttrs(l.href)}>${renderInline(l.c)}</a>`).join('')}</div>`;
        }
        return `<${b.ordered ? 'ol' : 'ul'} class="plain">${b.items.map((it) => `<li>${renderInline(it)}</li>`).join('')}</${b.ordered ? 'ol' : 'ul'}>`;
      case 'accordion':
        return `<div class="acc">${b.items.map((it) => `<details><summary>${renderInline(it.title)}</summary>${renderBlocks(it.body)}</details>`).join('')}</div>`;
      default: return '';
    }
  }).join('');
}

const fmtUpdated = (ymd) => new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${ymd}T12:00:00Z`));
const reviewed = (s) => (s.updated && DATE.test(s.updated) ? `<p class="reviewed">Last reviewed ${esc(fmtUpdated(s.updated))}</p>` : '');
const heading = (s) => (s.title ? `<h2${s.id ? ` id="${esc(s.id)}"` : ''}>${esc(s.title)}</h2>` : '');

/**
 * Layouts are chosen where a file is placed in index.html (data-layout), not in the file itself,
 * so the same file can be shown differently without editing it.
 *   section    (default) heading, text, "Last reviewed"
 *   hero       the landing page's top: eyebrow, big heading, text, and a list of links as buttons
 *   emergency  "Write this on your arm": eyebrow, number and phone from the settings; a ### starts the second box
 *   boxed      heading outside, text inside a coloured box
 *   event      an upcoming event: date, times and place from the settings (see eventOf), then the text
 *   photo      a photo from site/media/: settings image, alt (required), and optionally imageSmall and credit
 */
export function render(s, layout = 'section', { eager = false } = {}) {
  switch (layout) {
    case 'photo': {
      const m = s.meta;
      const srcset = m.imageSmall ? ` srcset="${esc(m.imageSmall)} 1024w, ${esc(m.image)} 2048w" sizes="(min-width: 1200px) 1120px, 100vw"` : '';
      return `<img class="photo" src="${esc(m.image)}"${srcset} alt="${esc(m.alt || '')}" decoding="async"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`
        + (m.credit ? `<p class="photo-credit">Photo: ${esc(m.credit)}</p>` : '');
    }
    case 'event': {
      const ev = eventOf(s);
      if (!ev || Date.now() > ev.ends) return ''; // over: js/events.js hides the space it took
      const when = ev.ride ? `Meet ${fmtClock(ev.starts)} · ride ${fmtClock(ev.ride)}` : `Starts ${fmtClock(ev.starts)}`;
      // Details on the left; from the first ### (the "Bring" list) on the right, on wide screens.
      const split = s.blocks.findIndex((b) => b.t === 'heading');
      const [main, side] = split < 0 ? [s.blocks, []] : [s.blocks.slice(0, split), s.blocks.slice(split)];
      return `<div class="event-main"><p class="eyebrow"><span class="pill pill-event">${esc(ev.kind)}</span> ${esc(fmtEventDay(ev.starts))}</p><h3 class="event-title"${s.id ? ` id="${esc(s.id)}"` : ''}>${esc(s.title)}</h3>`
        + `<p class="event-when"><strong>${esc(when)}</strong><br>${esc(ev.place)}</p>`
        + `<div class="cta"><a class="btn btn-event" href="/map/${esc(ev.id)}">📍 Show on map</a>${ev.link ? `<a class="btn btn-ghost" ${linkAttrs(ev.link)}>${esc(s.meta.linkLabel || 'Updates')}</a>` : ''}</div>`
        + `${renderBlocks(main)}</div>${side.length ? `<div class="event-side">${renderBlocks(side)}</div>` : ''}`;
    }
    case 'hero':
      return `${s.meta.eyebrow ? `<p class="eyebrow">${esc(s.meta.eyebrow)}</p>` : ''}<h1${s.id ? ` id="${esc(s.id)}"` : ''}>${esc(s.title)}</h1>${renderBlocks(s.blocks, { buttons: true })}`;
    case 'emergency': {
      const split = s.blocks.findIndex((b) => b.t === 'heading');
      const [top, rest] = split < 0 ? [s.blocks, []] : [s.blocks.slice(0, split), s.blocks.slice(split)];
      const say = rest.length ? `<div class="say"><p class="eyebrow">${renderInline(rest[0].c)}</p>${renderBlocks(rest.slice(1))}</div>` : '';
      return `<div class="arm"><p class="eyebrow">${esc(s.meta.eyebrow || '')}</p><a class="arm-num" ${linkAttrs(s.meta.phone || '')}>${esc(s.meta.number || '')}</a><div class="small">${renderBlocks(top)}</div></div>${say}`;
    }
    case 'boxed':
      return `${heading(s)}<div class="box">${renderBlocks(s.blocks)}</div>${reviewed(s)}`;
    default:
      return `${heading(s)}${renderBlocks(s.blocks)}${reviewed(s)}`;
  }
}

// ───────── Events ─────────
// An event file's settings: kind (the label, like "Ride" or "Talk"); icon (an emoji in the map pin); starts, ride (optional), ends as
// "YYYY-MM-DD HH:MM" Toronto time; place; at, or lat and lng (the map pin); link (where updates are
// posted). It shows until `ends`, then hides itself.
const WHEN = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})$/;
const toDate = (v) => { const m = WHEN.exec(String(v || '').trim()); return m ? torontoToDate(m[1], m[2]) : null; };
const fmtEventDay = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' }).format(d);
const fmtClock = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(d).replace(/\s?([ap])\.?m\.?/i, (_, x) => ` ${x.toUpperCase()}M`);

/** "Fri, Oct 30 · meet 6:00 PM · ride 6:30 PM" (or "Fri, Nov 13 · 7:00 PM" without a ride), for the map popup and cards. */
export const fmtEventShort = (ev) => [
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' }).format(ev.starts),
  ...(ev.ride ? [`meet ${fmtClock(ev.starts)}`, `ride ${fmtClock(ev.ride)}`] : [fmtClock(ev.starts)]),
].join(' · ');

/** "Walmer Rd & Lowther Ave" → ['Walmer Rd', 'Lowther Ave'], or null if it isn't two streets. */
export const streetsOf = (at) => { const p = String(at || '').split(/\s+(?:&|and|at)\s+|\s*[&/]\s*/i).map((x) => x.trim()).filter(Boolean); return p.length === 2 ? p : null; };
const hasLatLng = (m) => m.lat !== undefined && m.lng !== undefined;

/**
 * The event in a section's settings, or null if they're incomplete. Dates are real Date objects.
 * The pin is `at` (an intersection, found on the map by js/events.js) or, for spots that aren't at
 * one, `lat` and `lng`. `coords` is null until the intersection has been found.
 */
export function eventOf(s) {
  const m = s.meta;
  const [starts, ride, ends] = [toDate(m.starts), m.ride ? toDate(m.ride) : null, toDate(m.ends)];
  const coords = hasLatLng(m) ? [Number(m.lat), Number(m.lng)] : null;
  if (!starts || !ends || !m.place || !(coords ? coords.every(Number.isFinite) : streetsOf(m.at))) return null;
  return { id: `event-${s.id}`, section: s.id, title: s.title, kind: String(m.kind || '').trim() || 'Event', icon: String(m.icon || '').trim() || null, starts, ride, ends, place: m.place, at: streetsOf(m.at), coords, link: m.link || null, banner: m.banner || s.title };
}

/** Extra rules for a layout, checked by tools/check.mjs. */
export function checkLayout(s, layout) {
  const problems = [];
  const need = (k, test, msg) => { if (!test(s.meta[k] || '')) problems.push(`${s.file}: ${msg}`); };
  if (layout === 'hero' && !s.title) problems.push(`${s.file}: the landing page's top needs a "title:"`);
  if (layout === 'photo') {
    const MEDIA = /^\/media\/[a-z0-9-]+\.(jpe?g|png|webp|avif)$/;
    need('image', (v) => MEDIA.test(v), '"image" must be a file in site/media/, like /media/cyclists-on-bloor.jpg (lowercase words joined by dashes)');
    if (s.meta.imageSmall) need('imageSmall', (v) => MEDIA.test(v), '"imageSmall" must be a file in site/media/, like /media/cyclists-on-bloor-1024.jpg');
    need('alt', (v) => v.trim().length >= 15, '"alt" must describe the photo for people who can\'t see it, in a sentence (what\'s happening, who\'s there)');
    need('alt', (v) => !/^(image|photo|picture|graphic) of\b/i.test(v.trim()), '"alt" shouldn\'t start with "Photo of" or "Image of": screen readers already say it\'s an image');
  }
  if (layout === 'event') {
    if (!s.title || !s.id) problems.push(`${s.file}: an event needs a "title:" and an "id:"`);
    for (const k of ['starts', 'ends']) need(k, (v) => toDate(v), `"${k}" must be a Toronto date and time like 2026-10-30 18:00`);
    if (s.meta.kind) need('kind', (v) => String(v).trim().length <= 20, '"kind" is the short label on the event, like Ride, Rally, Talk or Town hall (20 letters at most)');
    if (s.meta.icon) need('icon', (v) => /^\p{Extended_Pictographic}[\p{Extended_Pictographic}\u200d\ufe0f\p{Emoji_Modifier}]*$/u.test(String(v).trim()), '"icon" (shown in the map pin) must be one emoji, like 🎤');
    if (s.meta.ride) need('ride', (v) => toDate(v), '"ride" must be a Toronto date and time like 2026-10-30 18:30');
    if (toDate(s.meta.starts) && toDate(s.meta.ends) && toDate(s.meta.ends) <= toDate(s.meta.starts)) problems.push(`${s.file}: "ends" must be after "starts"`);
    need('place', Boolean, '"place" (where to meet, as people should read it) is missing from the top of the file');
    if (hasLatLng(s.meta)) {
      need('lat', (v) => Number(v) > BOX.s && Number(v) < BOX.n, '"lat" must be the meeting spot\'s latitude in Toronto, like 43.66877');
      need('lng', (v) => Number(v) > BOX.w && Number(v) < BOX.e, '"lng" must be the meeting spot\'s longitude in Toronto, like -79.40591');
    } else {
      need('at', streetsOf, '"at" (where the map pin goes) must be an intersection, like "Walmer Rd & Lowther Ave". For a spot that isn\'t at one, use lat and lng instead');
    }
    if (s.meta.link) need('link', (v) => /^https:\/\/\S+$/.test(v), '"link" must start with https://');
  }
  if (layout === 'emergency') {
    need('eyebrow', Boolean, '"eyebrow" (the line above the number) is missing from the top of the file');
    need('number', Boolean, '"number" (the phone number as shown) is missing from the top of the file');
    need('phone', (v) => /^tel:\+?[\d-]+$/.test(v), '"phone" must be a tel: link, like tel:+18002650451');
  }
  return problems;
}
