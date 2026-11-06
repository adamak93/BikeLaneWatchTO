/** Joins class names and skips the empty ones: cn('sheet', open && 'open'). It doesn't resolve
 * clashing Tailwind classes, so don't pass two that set the same property. */
export const cn = (...names: (string | false | null | undefined)[]) =>
  names.filter(Boolean).join(' ');
