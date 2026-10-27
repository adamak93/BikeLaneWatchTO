// localStorage that never throws (private browsing, blocked storage, full quota).
// Only for conveniences on this device, like cached address lookups. Never visitor data.

export function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: the value just isn't remembered.
  }
}
