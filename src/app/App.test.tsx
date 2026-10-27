// The whole app in demo mode: every status renders with its words and sources.
import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App.tsx';

afterEach(() => {
  location.hash = '';
});

describe('App (demo mode)', () => {
  it('marks sample data so it can never pass for real reports', async () => {
    render(<App demo />);
    expect(await screen.findByRole('alert')).toHaveTextContent('SAMPLE DATA');
  });

  it('shows every report status, with unverified reports tagged rather than hidden', async () => {
    render(<App demo />);
    const list = document.getElementById('reports-list')!;
    expect(await within(list).findByText('Bloor St W & Islington Ave')).toBeInTheDocument();
    for (const label of ['Confirmed on site', 'Upcoming', 'Unverified report', 'Cleared']) {
      expect(within(list).getAllByText(label).length, label).toBeGreaterThan(0);
    }
    expect(within(list).getByText('Unverified · posted by @demo.bsky.social')).toBeInTheDocument();
  });

  it('never calls a City permit alone "confirmed", and shows where each stretch comes from', async () => {
    render(<App demo />);
    const list = document.getElementById('reports-list')!;
    const permitCard = (
      await within(list).findByText('Bloor St W: Islington Ave to Kipling Ave')
    ).closest('article')!;
    expect(within(permitCard).getByText(/Scheduled/)).toBeInTheDocument();
    expect(within(permitCard).getByRole('list', { name: 'Sources' })).toHaveTextContent(
      'City of Toronto permit',
    );
  });

  it('merges the hand-entered MTO stretch with the matching City permit', async () => {
    render(<App demo />);
    const list = document.getElementById('reports-list')!;
    const card = (
      await within(list).findByText('Bloor St W: Clissold Rd to Royal York Rd')
    ).closest('article')!;
    const sources = within(card).getByRole('list', { name: 'Sources' });
    expect(sources).toHaveTextContent('Ministry of Transportation');
    expect(sources).toHaveTextContent('City of Toronto permit');
    expect(within(card).getByText(/MTO says work is underway/)).toBeInTheDocument();
  });

  it('renders the info tab from the content files', () => {
    location.hash = '#info';
    render(<App demo />);
    const info = document.getElementById('panel-info')!;
    expect(within(info).getByRole('heading', { name: 'Legal help' })).toBeInTheDocument();
    // The emergency number appears twice: "write this on your arm", and in the legal help list.
    for (const link of within(info).getAllByRole('link', { name: '416-833-6137' })) {
      expect(link).toHaveAttribute('href', 'tel:+14168336137');
    }
    expect(within(info).getByText('Before you go')).toBeInTheDocument();
    const timeline = within(info).getByText('Jun 2025').closest('li')!;
    expect(timeline).toHaveTextContent("adds Avenue Rd and Queen's Park Crescent");
  });
});
