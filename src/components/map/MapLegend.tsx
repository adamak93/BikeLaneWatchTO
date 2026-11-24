/* The full legend at the bottom of the map's side panel. */

type MapLegendProps = {
  live: boolean
  hasEvent: boolean
}

export function MapLegend({ live, hasEvent }: MapLegendProps) {
  return (
    <div className="legend small">
      {hasEvent && <span><i style={{ background: 'var(--event)' }} />Event</span>}
      {live && (
        <>
          <span><i style={{ background: 'var(--crew)' }} />Verified</span>
          <span><i className="dash" />Unverified</span>
          <span><i style={{ background: 'var(--pending)' }} />Cleared</span>
        </>
      )}
      <span><i className="sm" style={{ background: 'var(--cam)' }} />Camera</span>
      {live && (
        <>
          <span><i className="line works" />Removal underway</span>
          <span><i className="line works planned" />Removal scheduled</span>
          <span><i className="line ended" />Removal permit ended</span>
        </>
      )}
      <span><i className="line" style={{ background: 'var(--map-threat)' }} />Bike lanes at risk</span>
      <span><i className="line removed" />Bike lanes removed</span>
      <span><i className="line city" />City work (permits)</span>
      <span><i className="line thin" style={{ background: 'var(--map-bike)' }} />Other bike lanes</span>
    </div>
  )
}
