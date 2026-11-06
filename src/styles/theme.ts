/* The styles as TypeScript sees them: the breakpoint, the token names in variables.css, and the
 * few fixed colours drawn from code (SVG on the map). Change a colour in variables.css, not here,
 * unless it's one of the fixed ones below.
 */

/** The desktop layout starts here. Keep in step with `--breakpoint-wide` in index.css and the
 * `min-width: 900px` blocks in this folder. */
export const WIDE = '(min-width: 900px)';

export const isWide = () => typeof matchMedia === 'function' && matchMedia(WIDE).matches;

/** The colour tokens in variables.css that code reads. */
export type ColorToken =
  'crew' | 'pending' | 'city' | 'event' | 'lane' | 'ink' | 'card' | 'map-threat' | 'map-bike';

/** A token's current value, so colours drawn from code follow light and dark mode. Read it when
 * drawing, not once at load: the value changes with the theme. */
export const cssVar = (name: ColorToken) =>
  getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();

/** Colours the map draws that are the same in light and dark. */
export const MAP_COLORS = {
  /** A marker with no fill given (the light-mode crew colour) */
  marker: '#e8501a',
  /** Marker outlines and the pin's dot */
  outline: '#fff',
  /** "You are here" */
  me: '#3b82f6',
} as const;
