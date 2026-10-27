import { describe, expect, it } from 'vitest';
import { linkTo } from './share.ts';

const loc = (search: string) =>
  ({ origin: 'https://example.test', pathname: '/', search }) as Location;

describe('linkTo', () => {
  it('builds a link to a part of the site', () => {
    expect(linkTo('map/abc', loc(''))).toBe('https://example.test/#map/abc');
  });

  it('never shares demo mode', () => {
    expect(linkTo('map', loc('?demo'))).toBe('https://example.test/#map');
    expect(linkTo('map', loc('?demo&x=1'))).toBe('https://example.test/?x=1#map');
    expect(linkTo('map', loc('?x=1&demo'))).toBe('https://example.test/?x=1#map');
  });
});
