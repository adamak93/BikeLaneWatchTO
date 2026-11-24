/* The short colour key floating over the map on phones (.map-key in map.css). */

type MapKeyProps = {
  /** Live crew reports and removal work are on (SHOW_LIVE, or ?demo). */
  live: boolean
  hasEvent: boolean
}

export function MapKey({ live, hasEvent }: MapKeyProps) {
  return (
    <div className="map-key" aria-hidden="true">
      {hasEvent && <span><i className="k-e" />Event</span>}
      {live && <span><i className="k-w" />Removal now</span>}
      <span><i className="k-t" />Lanes at risk</span>
      <span><i className="k-r" />Removed</span>
      <span><i className="k-c" />City work</span>
      <span><i className="k-b" />Bike lanes</span>
    </div>
  )
}
