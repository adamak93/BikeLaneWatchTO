// "Where this comes from": every source behind a stretch of work, with its dates and a link.
import { fmtDay, relTime, safeUrl } from '../../shared/core.ts';
import { SOURCE_NAMES } from '../../shared/sources.ts';
import type { Source } from '../../shared/types.ts';
import s from './reports.module.css';

const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');

function period(src: Source) {
  if (!src.start && !src.end) return '';
  return `${src.start ? fmtDay(src.start) : '?'} – ${src.end ? fmtDay(src.end) : 'no end date'}`;
}

function freshness(src: Source, now: number) {
  if (src.dropped) return 'no longer listed by the City';
  if (src.checked) return `checked ${relTime(new Date(src.checked), now)}`;
  if (src.kind === 'mto' || src.kind === 'organizers') return `last confirmed ${fmtDay(src.asOf)}`;
  return '';
}

export function SourceList({ sources, now }: { sources: Source[]; now: number }) {
  return (
    <ul className={s.sources} aria-label="Sources">
      {sources.map((src, i) => {
        const url = safeUrl(src.url);
        const details = [period(src), freshness(src, now)].filter(Boolean).join(' · ');
        return (
          <li key={i}>
            <b>{SOURCE_NAMES[src.kind]}</b>
            {src.kind === 'city-permit' && <span> · {src.label.replace(/^City permit /, '')}</span>}
            {details && <span className={s.srcDetails}> · {details}</span>}
            {url && (
              <>
                {' · '}
                <a href={url} target="_blank" rel="noopener">
                  {src.kind === 'city-permit' ? 'City map' : host(url)} ↗
                </a>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
