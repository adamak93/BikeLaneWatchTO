import { describe, expect, it } from 'vitest';
import { parse } from './parse.ts';

const md = (s: string) => parse(s, 'content/test.md');

describe('content parser', () => {
  it('reads the settings at the top', () => {
    const { section, problems } = md('---\ntitle: Legal help\nid: legal-help\nupdated: 2026-10-29\neyebrow: "Quoted"\n---\nHi');
    expect(problems).toEqual([]);
    expect(section).toMatchObject({ title: 'Legal help', id: 'legal-help', updated: '2026-10-29', meta: { eyebrow: 'Quoted' } });
  });

  it('turns bold, italic and links into nodes', () => {
    const { section } = md('**Bold** and *italic* and [a link](https://example.com)');
    expect(section.blocks[0]).toEqual({
      t: 'p',
      c: [
        { t: 'strong', c: [{ t: 'text', v: 'Bold' }] },
        { t: 'text', v: ' and ' },
        { t: 'em', c: [{ t: 'text', v: 'italic' }] },
        { t: 'text', v: ' and ' },
        { t: 'link', href: 'https://example.com', c: [{ t: 'text', v: 'a link' }] },
      ],
    });
  });

  it('makes an ordered list of bold dates a timeline, and needs a source for each entry', () => {
    const { section, problems } = md('1. **Oct 13, 2026** Work starts. [CBC](https://cbc.ca)\n2. **Oct 14, 2026** No source here');
    expect(section.blocks[0]!.t).toBe('timeline');
    expect(problems).toEqual(['content/test.md, line 2: timeline entry 2 ("Oct 14, 2026") needs a source link, like [CBC](https://…)']);
  });

  it('makes a list of bold names ending in links a contact list', () => {
    const { section, problems } = md('- **Duty counsel**: free advice [1-800-265-0451](tel:+18002650451)');
    expect(problems).toEqual([]);
    expect(section.blocks[0]).toMatchObject({
      t: 'contacts',
      items: [{ description: [{ t: 'text', v: 'free advice' }], link: { href: 'tel:+18002650451', label: '1-800-265-0451' } }],
    });
  });

  it('makes ### headings into accordion sections when asked', () => {
    const { section } = md('---\naccordion: true\n---\n### First\nA\n### Second\nB');
    expect(section.blocks).toHaveLength(1);
    expect(section.blocks[0]).toMatchObject({ t: 'accordion', items: [{ body: [{ t: 'p' }] }, { body: [{ t: 'p' }] }] });
  });

  it('makes > lines a warning box', () => {
    expect(md('> **Careful.** Text').section.blocks[0]!.t).toBe('callout');
  });

  it.each([
    ['<b>html</b>', /HTML isn't allowed/],
    ['[x](javascript:alert(1))', /must start with https:\/\//],
    ['[x](http://insecure.example)', /must start with https:\/\//],
    ['![photo](https://x.example/a.jpg)', /images aren't supported/],
    ['## Wrong level', /use ### for headings/],
    ['- item\n  - nested', /nested lists aren't supported/],
    ['---\ntitle: No id\n---\n', /needs an "id" too/],
    ['---\nid: Bad Id\n---\n', /lowercase letters/],
    ['---\nupdated: Oct 1\n---\n', /must be a date/],
    ['---\ntitle: x\n', /closing --- line/],
  ])('reports %j', (src, problem) => {
    expect(md(src).problems.join('\n')).toMatch(problem);
  });

  it('allows escaped characters', () => {
    expect(md('A \\*literal\\* star').section.blocks[0]).toEqual({ t: 'p', c: [{ t: 'text', v: 'A *literal* star' }] });
  });

  it('allows links to sections of this site', () => {
    expect(md('[More](#info/removals)').problems).toEqual([]);
  });
});
