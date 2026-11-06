import { describe, expect, it } from 'vitest';
import { isPagePath, parseRoute, pathFromHash } from './paths.ts';

describe('parseRoute', () => {
  it.each([
    ['/', '', { tab: 'involved', id: null, section: null }],
    ['/', '#volunteer', { tab: 'involved', id: null, section: 'volunteer' }],
    ['/map', '', { tab: 'map', id: null, section: null }],
    ['/map/', '', { tab: 'map', id: null, section: null }],
    [
      '/map/permit-Tor-RD032026-228',
      '',
      { tab: 'map', id: 'permit-Tor-RD032026-228', section: null },
    ],
    ['/map/at%3A%2F%2Fdid%3Aplc%3Ax', '', { tab: 'map', id: 'at://did:plc:x', section: null }],
    ['/info', '#legal-help', { tab: 'info', id: null, section: 'legal-help' }],
  ])('%s%s → page', (pathname, hash, want) => {
    expect(parseRoute(pathname, hash)).toEqual({ kind: 'page', ...want });
  });

  it.each([
    ['/', '#map', '/map'],
    ['/', '#info/removals', '/info#removals'],
    ['/', '#map/demo-1', '/map/demo-1'],
    ['/', '#cam/8052', '/map'],
    ['/cam/8052', '', '/map'],
    ['/nope', '#volunteer', '/#volunteer'],
  ])('%s%s → redirect to %s', (pathname, hash, to) => {
    expect(parseRoute(pathname, hash)).toEqual({ kind: 'redirect', to });
  });
});

describe('pathFromHash', () => {
  it('leaves plain section links alone', () => {
    expect(pathFromHash('#volunteer')).toBeNull();
    expect(pathFromHash('#involved/volunteer')).toBe('/#volunteer');
  });
});

describe('isPagePath', () => {
  it('tells pages from files', () => {
    expect(isPagePath('/map/x')).toBe(true);
    expect(isPagePath('/media/photo.jpg')).toBe(false);
    expect(isPagePath('/map/x/y')).toBe(false);
  });
});
