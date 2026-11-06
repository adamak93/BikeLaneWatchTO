/** Shown with ?demo, so sample data can never pass for real reports. Fixed above the page, which
 * body.is-demo (src/styles/globals.css) moves down to make room. */
export function DemoBanner() {
  return (
    <div
      className="fixed inset-x-0 top-0 z-50 flex h-7 items-center justify-center gap-2 bg-[repeating-linear-gradient(45deg,var(--color-demo)_0_14px,var(--color-demo-2)_14px_28px)] text-xs font-extrabold text-works-ink"
      role="alert"
    >
      SAMPLE DATA: not real reports ·{' '}
      <a className="text-inherit" href="/" data-reload>
        Live site
      </a>
    </div>
  );
}
