// What the map's markers and lines mean (desktop sidebar).
import s from './reports.module.css';

export function Legend() {
  return (
    <div className={`small ${s.legend}`}>
      <span>
        <i className={s.dot} style={{ background: 'var(--crew)' }} />
        Confirmed
      </span>
      <span>
        <i className={`${s.dot} ${s.dash}`} />
        Unverified
      </span>
      <span>
        <i className={s.dot} style={{ background: 'var(--pending)' }} />
        Cleared
      </span>
      <span>
        <i className={`${s.line} ${s.lWorks}`} />
        Removal underway (MTO or organizers)
      </span>
      <span>
        <i className={`${s.line} ${s.lWorks} ${s.lPermit}`} />
        City permit active
      </span>
      <span>
        <i className={`${s.line} ${s.lWorks} ${s.lPlanned}`} />
        Scheduled
      </span>
      <span>
        <i className={`${s.line} ${s.lEnded}`} />
        Ended
      </span>
      <span>
        <i className={s.line} style={{ background: 'var(--map-threat)' }} />
        Bike lanes covered by Bill 212
      </span>
      <span>
        <i className={`${s.line} ${s.thin}`} style={{ background: 'var(--map-bike)' }} />
        Other bike lanes
      </span>
    </div>
  );
}
