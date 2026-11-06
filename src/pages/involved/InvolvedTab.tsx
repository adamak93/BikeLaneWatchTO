import { Content } from '../../components/content/Content.tsx';
import { EventsBlock } from './EventsBlock.tsx';

/** Get involved: the landing page. All the words are in content/involved/. */
export function InvolvedTab({ active }: { active: boolean }) {
  return (
    <section
      className="panel scroll"
      id="panel-involved"
      role="tabpanel"
      aria-labelledby="tab-involved"
      hidden={!active}
    >
      <div className="wrap involved-wrap">
        <Content file="involved/photo.md" className="photo-wrap" eager />
        <Content file="involved/hero.md" className="hero" />
        <EventsBlock />
        <div className="involved-main">
          <Content file="involved/volunteer.md" />
          <Content file="involved/donate.md" />
          <Content file="involved/stay-updated.md" />
        </div>
        <aside className="involved-side">
          <Content file="involved/key-dates.md" />
          <Content file="involved/closed-lane.md" />
        </aside>
      </div>
    </section>
  );
}
