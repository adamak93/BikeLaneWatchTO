import { useApp } from '../../app/AppContext.ts';

/** Phones: the small key in the map's corner. (Desktop shows the fuller <Legend> in the sidebar.) */
export function MapKey() {
  const { live, events } = useApp();
  return (
    <div className="map-key" aria-hidden="true">
      {events.length > 0 && (
        <span>
          <i className="k-e" />
          Event
        </span>
      )}
      {live && (
        <span>
          <i className="k-w" />
          Removal now
        </span>
      )}
      <span>
        <i className="k-t" />
        Lanes at risk
      </span>
      <span>
        <i className="k-c" />
        City work
      </span>
      <span>
        <i className="k-b" />
        Bike lanes
      </span>
    </div>
  );
}

/** Desktop: everything the map can show, under the list. */
export function Legend() {
  const { live, events } = useApp();
  return (
    <div className="legend small">
      {events.length > 0 && (
        <span>
          <i className="bg-event" />
          Event
        </span>
      )}
      {live && (
        <>
          <span>
            <i className="bg-crew" />
            Verified
          </span>
          <span>
            <i className="dash" />
            Unverified
          </span>
          <span>
            <i className="bg-pending" />
            Cleared
          </span>
          <span>
            <i className="line works" />
            Removal underway
          </span>
          <span>
            <i className="line works planned" />
            Removal scheduled
          </span>
          <span>
            <i className="line ended" />
            Removal permit ended
          </span>
        </>
      )}
      <span>
        <i className="line bg-map-threat" />
        Bike lanes at risk
      </span>
      <span>
        <i className="line city" />
        City work (permits)
      </span>
      <span>
        <i className="line thin bg-map-bike" />
        Other bike lanes
      </span>
    </div>
  );
}
