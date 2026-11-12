/** A CSS custom property's current value, like cssVar('--crew'). The map's markers take colours from base.css this way. */
export const cssVar = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
