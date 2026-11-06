/* How a content file is shown. The layout is chosen where the file is placed (PLACEMENTS in
 * src/components/content/files.ts), not in the file itself, so the same file can be shown differently without editing it.
 *   section    (default) heading, text, "Last reviewed"
 *   hero       the landing page's top: eyebrow, big heading, text, and a list of links as buttons
 *   emergency  "Write this on your arm": eyebrow, number and phone from the settings; a ### starts the second box
 *   boxed      heading outside, text inside a coloured box
 *   event      an upcoming event: date, times and place from the settings, then the text
 *   photo      a photo from public/media/: settings image, alt (required), and optionally imageSmall and credit
 */
import { DATE, type Block, type Section } from './parse.ts';
import { eventOf, fmtClock, fmtEventDay } from './events.ts';
import type { Layout } from './files.ts';
import { Blocks } from './Blocks.tsx';
import { Inline, linkProps } from './Inline.tsx';
import { ButtonLink } from '../ui/Button.tsx';

const fmtUpdated = (ymd: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }).format(
    new Date(`${ymd}T12:00:00Z`),
  );

function Reviewed({ s }: { s: Section }) {
  return s.updated && DATE.test(s.updated) ? (
    <p className="reviewed">Last reviewed {fmtUpdated(s.updated)}</p>
  ) : null;
}

function Heading({ s }: { s: Section }) {
  return s.title ? <h2 id={s.id || undefined}>{s.title}</h2> : null;
}

/** Splits at the first ### heading: what comes before it, and the rest. */
function splitAtHeading(blocks: Block[]): [Block[], Block[]] {
  const at = blocks.findIndex((b) => b.t === 'heading');
  return at < 0 ? [blocks, []] : [blocks.slice(0, at), blocks.slice(at)];
}

function Photo({ s, eager }: { s: Section; eager: boolean }) {
  const m = s.meta;
  return (
    <>
      <img
        className="photo"
        src={m.image}
        srcSet={m.imageSmall ? `${m.imageSmall} 1024w, ${m.image} 2048w` : undefined}
        sizes={m.imageSmall ? '(min-width: 1200px) 1120px, 100vw' : undefined}
        alt={m.alt || ''}
        decoding="async"
        {...(eager ? { fetchPriority: 'high' } : { loading: 'lazy' })}
      />
      {m.credit && <p className="photo-credit">Photo: {m.credit}</p>}
    </>
  );
}

function EventLayout({ s }: { s: Section }) {
  const ev = eventOf(s);
  if (!ev) return null; // incomplete settings: the tests say which
  const when = [`Meet ${fmtClock(ev.starts)}`, ev.ride && `ride ${fmtClock(ev.ride)}`].filter(Boolean).join(' · ');
  // Details on the left; from the first ### (the "Bring" list) on the right, on wide screens.
  const [main, side] = splitAtHeading(s.blocks);
  return (
    <>
      <div className="wide:only:col-span-full">
        <p className="eyebrow text-event opacity-100">{fmtEventDay(ev.starts)}</p>
        <h3 className="mt-0.5 mb-2 text-xl" id={s.id || undefined}>
          {s.title}
        </h3>
        <p className="mb-1">
          <strong>{when}</strong>
          <br />
          {ev.place}
        </p>
        <div className="mt-2.5 mb-3.5 flex flex-wrap gap-2.5">
          <ButtonLink variant="event" href={`/map/${ev.id}`}>
            📍 Show on map
          </ButtonLink>
          {ev.link && (
            <ButtonLink variant="ghost" {...linkProps(ev.link)}>
              {ev.linkLabel}
            </ButtonLink>
          )}
        </div>
        <Blocks blocks={main} />
      </div>
      {side.length > 0 && (
        <div className="wide:[&>:first-child]:mt-1">
          <Blocks blocks={side} />
        </div>
      )}
    </>
  );
}

function Emergency({ s }: { s: Section }) {
  const [top, rest] = splitAtHeading(s.blocks);
  const [sayHeading, ...say] = rest;
  return (
    <>
      <div className="arm">
        <p className="eyebrow">{s.meta.eyebrow}</p>
        <a className="arm-num" {...linkProps(s.meta.phone || '')}>
          {s.meta.number}
        </a>
        <div className="small">
          <Blocks blocks={top} />
        </div>
      </div>
      {sayHeading?.t === 'heading' && (
        <div className="say">
          <p className="eyebrow">
            <Inline nodes={sayHeading.c} />
          </p>
          <Blocks blocks={say} />
        </div>
      )}
    </>
  );
}

export function SectionLayout({ s, layout, eager = false }: { s: Section; layout: Layout; eager?: boolean }) {
  switch (layout) {
    case 'photo':
      return <Photo s={s} eager={eager} />;
    case 'event':
      return <EventLayout s={s} />;
    case 'hero':
      return (
        <>
          {s.meta.eyebrow && <p className="eyebrow">{s.meta.eyebrow}</p>}
          <h1 id={s.id || undefined}>{s.title}</h1>
          <Blocks blocks={s.blocks} buttons />
        </>
      );
    case 'emergency':
      return <Emergency s={s} />;
    case 'boxed':
      return (
        <>
          <Heading s={s} />
          <div className="box">
            <Blocks blocks={s.blocks} />
          </div>
          <Reviewed s={s} />
        </>
      );
    case 'section':
      return (
        <>
          <Heading s={s} />
          <Blocks blocks={s.blocks} />
          <Reviewed s={s} />
        </>
      );
  }
}
