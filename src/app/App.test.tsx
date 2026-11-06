// @vitest-environment jsdom
/* The whole page, rendered with the real content files and map data, at phone width. */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PLACEMENTS } from '../components/content/files.ts';
import { App } from './App.tsx';

/** Opens the page at `url`, like typing it into the address bar. */
function open(url: string, props: { demo?: boolean; live?: boolean } = {}) {
  history.replaceState(null, '', url);
  return render(<App demo={props.demo ?? false} live={props.live} />);
}

const panel = (tab: string) => document.getElementById(`panel-${tab}`)!;

afterEach(() => {
  vi.useRealTimers();
});

describe('tabs and links', () => {
  it('opens on Get involved', () => {
    open('/');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      "Help keep Toronto's bike lanes",
    );
    expect(panel('involved')).toBeVisible();
    expect(panel('map')).not.toBeVisible();
    expect(screen.getByRole('tab', { name: /Get involved/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('switches tabs without reloading, and updates the address and title', async () => {
    open('/');
    await userEvent.click(screen.getByRole('tab', { name: /Rights & info/ }));
    expect(location.pathname).toBe('/info');
    expect(panel('info')).toBeVisible();
    expect(panel('involved')).not.toBeVisible();
    expect(document.title).toBe('Rights & info · Bike Lane Watch TO');
  });

  it('follows links between sections in the content files', async () => {
    open('/');
    await userEvent.click(
      within(panel('involved')).getByRole('link', { name: /More about the removals/ }),
    );
    expect(location.pathname + location.hash).toBe('/info#removals');
    expect(panel('info')).toBeVisible();
  });

  it('goes back with the browser', async () => {
    open('/');
    await userEvent.click(screen.getByRole('tab', { name: /Map/ }));
    act(() => {
      history.back();
    });
    await waitFor(() => expect(panel('involved')).toBeVisible());
  });

  it.each([
    ['/#info/removals', '/info#removals'],
    ['/#map', '/map'],
    ['/cam/8052', '/map'],
    ['/not-a-page', '/'],
  ])('rewrites the old link %s to %s', (from, to) => {
    open(from);
    expect(location.pathname + location.hash).toBe(to);
  });

  it('keeps ?demo on links within the site', async () => {
    open('/?demo', { demo: true });
    await userEvent.click(screen.getByRole('tab', { name: /Map/ }));
    expect(location.pathname + location.search).toBe('/map?demo');
  });
});

describe('Rights & info', () => {
  it('shows the duty counsel number as a phone link', () => {
    open('/info');
    const arm = panel('info').querySelector('.arm')!; // "Write this on your arm"
    expect(
      within(arm as HTMLElement).getByRole('link', { name: '1-800-265-0451' }),
    ).toHaveAttribute('href', 'tel:18002650451');
  });

  it('lists the trusted sources only while live reports are on', () => {
    const { unmount } = open('/info', { live: false });
    expect(within(panel('info')).queryByText('Trusted sources')).toBeNull();
    unmount();
    open('/info?demo', { demo: true });
    expect(within(panel('info')).getByText('Trusted sources')).toBeInTheDocument();
  });
});

describe('map, with live reports off', () => {
  it('shows the lanes at risk, the note and no report button', () => {
    open('/map', { live: false });
    const map = panel('map');
    expect(
      within(map).getByRole('button', { name: 'Lanes at risk and City work' }),
    ).toBeInTheDocument();
    expect(
      within(map).getByText(/The bright green lanes are the ones the province plans to remove/),
    ).toBeInTheDocument();
    expect(within(map).queryByRole('button', { name: /Report/ })).toBeNull();
    expect(
      within(map).getByRole('application', { name: 'Map of the bike lanes at risk' }),
    ).toBeInTheDocument();
  });
});

describe('map, with sample data (?demo)', () => {
  it('says the data is sample data', () => {
    open('/map?demo', { demo: true });
    expect(screen.getByRole('alert')).toHaveTextContent('SAMPLE DATA');
  });

  it('lists verified reports, and unverified ones when asked', async () => {
    open('/map?demo', { demo: true });
    const map = panel('map');
    await waitFor(() =>
      expect(within(map).getByText('Bloor St W & Islington Ave')).toBeInTheDocument(),
    );
    // The sample data has a removal underway, so the summary leads with it once the stretch is placed on the map.
    await waitFor(() =>
      expect(
        within(map).getByRole('button', {
          name: '🚧 1 removal underway · 2 verified · 1 unverified',
        }),
      ).toBeInTheDocument(),
    );
    expect(within(map).queryByText('University Ave & Dundas St W')).toBeNull();

    await userEvent.click(within(map).getByRole('button', { name: 'Unverified' }));
    expect(within(map).getByText('University Ave & Dundas St W')).toBeInTheDocument();
    expect(localStorage.getItem('pref:pending')).toBe('true');
  });

  it('lists removal work and City work', async () => {
    open('/map?demo', { demo: true });
    const map = panel('map');
    await waitFor(() =>
      expect(within(map).getByText(/City work on these streets \(2\)/)).toBeInTheDocument(),
    );
    expect(within(map).getByText('University Ave: Armoury St to Dundas St W')).toBeInTheDocument();
  });

  it('highlights the report a /map/<id> link points to', async () => {
    open('/map/demo-1?demo', { demo: true });
    await waitFor(() =>
      expect(document.querySelector('[data-id="demo-1"]')).toHaveClass('focused'),
    );
  });

  it('writes the Bluesky post as the visitor fills in the report form', async () => {
    open('/map?demo', { demo: true });
    await userEvent.click(screen.getByRole('button', { name: '＋ Report crew' }));
    const dialog = document.getElementById('report-dialog')!;
    expect(dialog).toHaveAttribute('open');
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: /Where/ }),
      'Bloor St W & Spadina Ave',
    );
    expect(
      (within(dialog).getByRole('textbox', { name: 'Post preview' }) as HTMLTextAreaElement).value,
    ).toContain('Where: Bloor St W & Spadina Ave');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(dialog).not.toHaveAttribute('open');
  });
});

describe('events', () => {
  // The Critical Mass ride in content/events/ runs Oct 30, 2026, 6 PM to 3 AM.
  const during = () =>
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-29T12:00:00-04:00') });

  it('shows an upcoming event on the landing page and in a banner, until closed', async () => {
    during();
    open('/');
    expect(screen.getByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    const banner = screen.getByRole('link', { name: /Critical Mass ride/ });
    expect(banner).toHaveAttribute('href', '/#critical-mass');
    await userEvent.click(screen.getByRole('button', { name: 'Hide this notice' }));
    expect(screen.queryByRole('button', { name: 'Hide this notice' })).toBeNull();
    expect(localStorage.getItem('banner:closed:event-critical-mass')).toBe('true');
  });

  it('hides events after they end', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-03T12:00:00-05:00') });
    open('/');
    expect(screen.queryByRole('heading', { name: 'Upcoming events' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hide this notice' })).toBeNull();
  });
});

it('every content file in PLACEMENTS is on the page', () => {
  // Some files show only with live reports on (the report form), others only with them off (the map's note).
  const shown = new Set<string | undefined>();
  for (const live of [true, false]) {
    const { unmount } = open('/', { live });
    document
      .querySelectorAll<HTMLElement>('[data-content]')
      .forEach((e) => shown.add(e.dataset.content));
    unmount();
  }
  const missing = Object.keys(PLACEMENTS).filter((f) => !shown.has(f));
  expect(
    missing,
    'listed in PLACEMENTS (src/components/content/files.ts) but no <Content file=… /> shows it',
  ).toEqual([]);
});
