import { useApp } from '../../app/AppContext.ts';
import { SectionLayout } from '../../components/content/layouts.tsx';

/** "Upcoming events" on the landing page, one card per event (content/events/). Gone when there are none. */
export function EventsBlock() {
  const { events } = useApp();
  if (!events.length) return null;
  return (
    // Spans both columns of the landing page on desktop
    <section className="mt-5 mb-1 wide:col-span-full">
      <h2 className="mt-0 mb-2.5" id="events">
        Upcoming events
      </h2>
      <div className="grid gap-3">
        {events.map((ev) => (
          // On desktop the "Bring" list sits beside the details, so the card is shorter.
          // [&_…] reach into the text from the content file.
          <div
            key={ev.id}
            className="rounded-card border-l-6 border-event bg-event-soft px-4.5 py-4 empty:hidden wide:grid wide:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] wide:gap-x-9 wide:px-6 wide:py-5 [&_p:last-child]:m-0 [&_ul.plain]:mb-2.5"
          >
            <SectionLayout s={ev.sectionData} layout="event" />
          </div>
        ))}
      </div>
    </section>
  );
}
