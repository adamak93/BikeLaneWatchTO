import { PLACEMENTS, sectionFor, type ContentFile } from './files.ts';
import { SectionLayout } from './layouts.tsx';

interface Props {
  /** A file in content/, listed in PLACEMENTS (src/components/content/files.ts). */
  file: ContentFile;
  /** Classes for the wrapper element, e.g. "hero" or "disclaimer small" (see src/styles/content.css). */
  className?: string;
  /** For a photo at the top of the first page: load it straight away. */
  eager?: boolean;
}

/** Shows one content file with its layout. The wrapper's data-content lets the tests find every placed file. */
export function Content({ file, className, eager }: Props) {
  const s = sectionFor(file);
  return (
    <div className={className} data-content={file}>
      {s ? (
        <SectionLayout s={s} layout={PLACEMENTS[file]} eager={eager} />
      ) : (
        <p className="muted small">This section couldn't load. Try refreshing the page.</p>
      )}
    </div>
  );
}
