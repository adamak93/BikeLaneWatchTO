import { useState } from 'react';
import { storage } from '../../utils/storage.ts';
import { useApp } from '../../app/AppContext.ts';

const closedKey = (id: string) => `banner:closed:${id}`;

/** The soonest event this visitor hasn't closed, under the top bar on every tab. Closing is remembered per event, in this browser only. */
export function EventBanner() {
  const { events } = useApp();
  const [closed, setClosed] = useState<string[]>([]);
  const ev = events.find((e) => !closed.includes(e.id) && !storage.get(closedKey(e.id), false));
  if (!ev) return null;
  const close = () => {
    storage.set(closedKey(ev.id), true);
    setClosed((c) => [...c, ev.id]);
  };
  return (
    // Row 2 of the page grid, under the top bar
    <div className="z-19 row-2 flex min-h-10 items-center gap-1.5 bg-event pr-1 pl-3.5 text-white">
      <a
        className="min-w-0 flex-1 py-2.25 text-sm font-extrabold text-inherit no-underline"
        href={`/#${ev.section}`}
      >
        🚲 {ev.banner} →
      </a>
      <button
        type="button"
        className="size-10 flex-none cursor-pointer rounded-lg border-0 bg-transparent text-base text-inherit"
        aria-label="Hide this notice"
        onClick={close}
      >
        ✕
      </button>
    </div>
  );
}
