/* localStorage that never throws (private mode, blocked storage). Only for this visitor's own
 * preferences: the site never stores anything about visitors anywhere else.
 */
export const storage = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem(key);
      return v ? (JSON.parse(v) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // private mode or blocked storage: the preference just isn't remembered
    }
  },
};
