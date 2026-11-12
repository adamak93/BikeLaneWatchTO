/**
 * How a section is shown. Chosen where a file is placed on a page, not in the file itself, so the same
 * file can be shown differently without editing it.
 *   section    (default) heading, text, "Last reviewed"
 *   hero       the landing page's top: eyebrow, big heading, text, and a list of links as buttons
 *   emergency  "Write this on your arm": eyebrow, number and phone from the settings; a ### starts the second box
 *   boxed      heading outside, text inside a coloured box
 *   event      an upcoming event: date, times and place from the settings (see eventOf), then the text
 *   photo      a photo from public/media/: settings image, alt (required), and optionally imageSmall and credit
 */
export type Layout = 'section' | 'hero' | 'emergency' | 'boxed' | 'event' | 'photo'
