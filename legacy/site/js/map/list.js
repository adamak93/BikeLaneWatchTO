/* Fills the report list: events, removal work, crew reports, ended permits, then other City work. */
import { $ } from '../lib/dom.js';
import { state } from '../state.js';
import { statusOf, visible, reportCard } from './reports.js';
import { worksCard } from './works.js';
import { cityWorkSection } from './city-work.js';
import { restoreHighlight } from './sheet.js';
import { eventCards } from '../events.js';

export function renderList() {
  const { items, works, prefs } = state;
  const order = { active: 0, upcoming: 1, pending: 2, cleared: 3 };
  const list = items.filter(visible)
    .sort((a, b) => order[statusOf(a)] - order[statusOf(b)] || (statusOf(a) === 'upcoming' ? a.when - b.when : b.when - a.when));
  const verified = items.filter((s) => ['active', 'upcoming'].includes(statusOf(s))).length;
  const pending = items.filter((s) => statusOf(s) === 'pending').length;

  let summary;
  const underway = works.filter((w) => w.status === 'active').length;
  if (underway) { // keep it to one line on phones
    summary = `🚧 ${underway} removal${underway > 1 ? 's' : ''} underway · ${verified ? `${verified} verified` : 'no crew reports'}${pending ? ` · ${pending} unverified` : ''}`;
  } else {
    summary = verified
      ? `${verified} verified crew location${verified > 1 ? 's' : ''}${pending ? ` · ${pending} unverified` : ''}`
      : pending ? `No verified crews · ${pending} unverified` : 'No crews reported right now';
  }
  $('#sheet-summary').textContent = summary;

  const empty = !list.length ? `<div class="empty">No ${prefs.pending ? '' : 'verified '}crew reports right now.<br>Seen a crew? Tap <b>＋ Report crew</b>.${!prefs.pending && pending ? `<br><button class="btn btn-ghost btn-sm" data-show-pending style="margin-top:8px">Show ${pending} unverified</button>` : ''}</div>` : '';
  const current = works.filter((w) => w.status !== 'ended');
  const ended = works.filter((w) => w.status === 'ended');
  $('#sightings').innerHTML = eventCards() + current.map(worksCard).join('') + empty + list.map(reportCard).join('') + ended.map(worksCard).join('') + cityWorkSection();
  restoreHighlight();
}
