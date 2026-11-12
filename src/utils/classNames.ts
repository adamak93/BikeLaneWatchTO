/** Joins class names, skipping empty ones: cx('btn', small && 'btn-sm'). */
export const cx = (...names: (string | false | null | undefined)[]): string => names.filter(Boolean).join(' ')
