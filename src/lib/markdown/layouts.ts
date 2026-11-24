/**
 * How a section is shown. Each file says which in its settings (`layout: timeline`), so reading the file is
 * enough to know how it will look. Which page it's on is set by its folder (see PAGE_FOLDERS).
 *   section    heading, text, "Last reviewed"
 *   timeline   a section whose numbered lists are timelines: each item starts with a **bold date** and has a source link
 *   accordion  a section where each ### heading and what follows it opens and closes
 *   boxed      heading outside, text inside a coloured box
 *   hero       the landing page's top: eyebrow, big heading, text, and a list of links as buttons
 *   emergency  "Write this on your arm": eyebrow, number and phone from the settings; a ### starts the second box
 *   photo      a photo from public/media/: settings image, alt (required), and optionally imageSmall and credit
 *   event      an upcoming event (only in events/): date, times and place from the settings (see eventOf), then the text
 */
export const LAYOUTS = ['section', 'timeline', 'accordion', 'boxed', 'hero', 'emergency', 'photo', 'event'] as const
export type Layout = (typeof LAYOUTS)[number]

export const isLayout = (v: string): v is Layout => (LAYOUTS as readonly string[]).includes(v)

/** Each content folder and the page its files are shown on. Files in a folder can only be placed on that page. */
export const PAGE_FOLDERS = {
  involved: 'Get involved',
  info: 'Rights & info',
  map: 'Map',
  events: 'Get involved and Map (one file per event)',
} as const
export type PageFolder = keyof typeof PAGE_FOLDERS
