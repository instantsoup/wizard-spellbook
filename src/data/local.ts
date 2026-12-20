// Small per-device preferences (theme, filters, the open book) kept in localStorage. Storage can
// be missing or blocked (private windows, cleared site data), so reads and writes never throw:
// the preference just isn't remembered.

export function readLocal(key: string): string | undefined {
  try {
    return localStorage.getItem(key) ?? undefined
  } catch {
    return undefined
  }
}

/** Saves a value; undefined removes it. */
export function writeLocal(key: string, value: string | undefined) {
  try {
    if (value === undefined) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* not remembered */
  }
}

/** Reads a JSON value; undefined if it is missing or unreadable. */
export function readLocalJson<T>(key: string): T | undefined {
  const raw = readLocal(key)
  if (raw === undefined) return undefined
  try {
    return JSON.parse(raw) as T
  } catch {
    return undefined
  }
}
