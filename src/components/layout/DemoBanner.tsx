/* Shown with ?demo, so sample data can never pass for real reports. */

export function DemoBanner() {
  return (
    <div className="demo-banner" role="alert">
      {/* A full page load, which drops ?demo. */}
      SAMPLE DATA: not real reports · <a href="/" data-reload>Live site</a>
    </div>
  )
}
