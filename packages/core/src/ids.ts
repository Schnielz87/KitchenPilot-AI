/** IDs: kryptografisch zufällig, Fallback für alte WebViews. */
export function newId(prefix = ''): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  const raw = c?.randomUUID ? c.randomUUID() : 'xxxxxxxxxxxx4xxxyxxxxxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = c?.getRandomValues ? c.getRandomValues(new Uint8Array(1))[0] % 16 : Math.floor(Math.random() * 16);
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
  return prefix ? `${prefix}_${raw}` : raw;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Tiefe Kopie für reine JSON-Daten. */
export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
