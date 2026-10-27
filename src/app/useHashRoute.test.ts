import { describe, expect, it } from 'vitest';
import { parseHash } from './useHashRoute.ts';

describe('parseHash', () => {
  it('reads tabs and deep links', () => {
    expect(parseHash('')).toEqual({ tab: 'map', id: null });
    expect(parseHash('#map')).toEqual({ tab: 'map', id: null });
    expect(parseHash('#info')).toEqual({ tab: 'info', id: null });
    expect(parseHash('#info/involved')).toEqual({ tab: 'info', id: 'involved' });
  });

  it('decodes report ids, which contain slashes', () => {
    const id = 'at://did:plc:abc/app.bsky.feed.post/3xyz';
    expect(parseHash(`#map/${encodeURIComponent(id)}`)).toEqual({ tab: 'map', id });
  });

  it('opens the map for old camera links and anything unknown', () => {
    expect(parseHash('#cam/8052')).toEqual({ tab: 'map', id: null });
    expect(parseHash('#nonsense')).toEqual({ tab: 'map', id: null });
  });
});
