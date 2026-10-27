import { describe, expect, it } from 'vitest';
import { ContentError, parseAll, parseInfo, parseWork } from './parse.ts';

const info = (md: string) => {
  const problems: string[] = [];
  const section = parseInfo('test', md, problems);
  return { section, problems };
};

describe('info sections', () => {
  it('reads the title, id and review date from the top of the file', () => {
    const { section, problems } = info(
      '---\ntitle: Legal help\nid: legal-help\nupdated: 2026-10-14\n---\n\nHi.',
    );
    expect(problems).toEqual([]);
    expect(section).toMatchObject({ title: 'Legal help', id: 'legal-help', updated: '2026-10-14' });
    expect(section.blocks).toEqual([{ t: 'p', c: [{ t: 'text', v: 'Hi.' }] }]);
  });

  it('turns "- **Name**: description [label](link)" lists into contact rows', () => {
    const { section, problems } = info('- **MDC**: Legal support [416-833-6137](tel:+14168336137)');
    expect(problems).toEqual([]);
    expect(section.blocks[0]).toEqual({
      t: 'contacts',
      items: [
        {
          name: [{ t: 'text', v: 'MDC' }],
          description: [{ t: 'text', v: 'Legal support' }],
          link: { href: 'tel:+14168336137', label: '416-833-6137' },
        },
      ],
    });
  });

  it('says which contact is missing its link', () => {
    const { problems } = info('- **A**: one [a.ca](https://a.ca)\n- **B**: two, no link');
    expect(problems).toEqual([
      expect.stringMatching(/content\/info\/test\.md, line 2: contact 2 should look like/),
    ]);
  });

  it('turns numbered lists with bold dates into a timeline, and requires a source on each entry', () => {
    const ok = info('1. **Nov 2024** Bill passes [Source](https://example.com)');
    expect(ok.problems).toEqual([]);
    expect(ok.section.blocks[0]).toMatchObject({ t: 'timeline', items: [{ date: 'Nov 2024' }] });

    const missing = info('1. **Nov 2024** Bill passes');
    expect(missing.problems).toEqual([expect.stringContaining('("Nov 2024") needs a source link')]);
  });

  it('turns ### headings into collapsible sections when the file says accordion: true', () => {
    const { section } = info(
      '---\naccordion: true\n---\n\nIntro.\n\n### Before you go\n\n- Bring water',
    );
    expect(section.blocks).toEqual([
      { t: 'p', c: [{ t: 'text', v: 'Intro.' }] },
      {
        t: 'accordion',
        items: [
          {
            title: [{ t: 'text', v: 'Before you go' }],
            body: [{ t: 'list', ordered: false, items: [[{ t: 'text', v: 'Bring water' }]] }],
          },
        ],
      },
    ]);
  });

  it('turns > quotes into warning boxes', () => {
    expect(info('> **Careful.** Public chat.').section.blocks[0]).toMatchObject({ t: 'callout' });
  });

  it('rejects HTML and unsafe links', () => {
    expect(info('<script>x</script>').problems[0]).toContain("HTML isn't allowed");
    expect(info('[x](javascript:alert(1))').problems[0]).toContain(
      'must start with https://, tel:, mailto:',
    );
    expect(info('[x](http://insecure.example)').problems[0]).toContain('must start with https://');
  });

  it('checks the review date format', () => {
    expect(info('---\nupdated: Oct 14\n---\n').problems[0]).toContain('"updated" must be a date');
  });
});

describe('works entries', () => {
  const work = (fm: string, body = 'Details.') => {
    const problems: string[] = [];
    return { entry: parseWork('test', `---\n${fm}\n---\n\n${body}`, problems), problems };
  };
  const valid =
    'street: Bloor St W\nfrom: Clissold Rd\nto: Royal York Rd\nsource: mto\nlink: https://example.com\nstart: 2026-10-13\nend:\nconfirmed: 2026-10-14';

  it('reads a valid entry', () => {
    const { entry, problems } = work(valid);
    expect(problems).toEqual([]);
    expect(entry).toMatchObject({
      title: 'Bloor St W: Clissold Rd to Royal York Rd',
      end: null,
      details: 'Details.',
    });
  });

  it('requires a source link and a known source', () => {
    const { problems } = work(
      valid.replace('link: https://example.com', '').replace('source: mto', 'source: news'),
    );
    expect(problems).toEqual([
      expect.stringContaining('"link" is missing'),
      expect.stringContaining('"source" must be mto or organizers'),
    ]);
  });

  it('checks dates', () => {
    const { problems } = work(valid.replace('end:', 'end: 2026-10-01'));
    expect(problems).toEqual([expect.stringContaining('"end" (2026-10-01) is before "start"')]);
  });
});

describe('parseAll', () => {
  it('requires the anchors other pages link to', () => {
    expect(() => parseAll({ info: { a: '---\nid: a\n---\n' }, works: {} })).toThrow(ContentError);
  });
});
