import type { Stock, Bar } from "../../shared/market";
import type { History } from "./screening";

export function readTab<T>(
  key: string,
  fallback: T,
  valid: (value: T) => boolean,
): T {
  try {
    const value = JSON.parse(
      sessionStorage.getItem("cuevest:screen:v1:" + key) ?? "null",
    );
    return value && valid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}
export function writeTab(key: string, value: unknown) {
  try {
    sessionStorage.setItem("cuevest:screen:v1:" + key, JSON.stringify(value));
  } catch {
    /* Storage can be disabled or full. Keep the in-memory data. */
  }
}

export function storedRows() {
  return readTab<Stock[]>(
    "rows",
    [],
    (rows) =>
      Array.isArray(rows) &&
      rows.every(
        (row) =>
          typeof row.symbol === "string" &&
          typeof row.version === "string" &&
          typeof row.history_version === "string" &&
          typeof row.indices === "string",
      ),
  );
}

type Patch = { ticker: string; stock: Stock | null };
export function applyChanges(rows: Stock[], delta: Patch[]) {
  if (!delta.length) return rows;
  const next = new Map(rows.map((s) => [s.symbol, s]));
  for (const { ticker, stock } of delta) {
    if (stock) next.set(ticker, stock);
    else next.delete(ticker);
  }
  return [...next.values()].sort(
    (a, b) =>
      (b.cap ?? -Infinity) - (a.cap ?? -Infinity) ||
      a.symbol.localeCompare(b.symbol),
  );
}

type Series = { charts: Bar[]; histories: History | null };
export type Entry<T> = { version: string | null; value: T };
let connection: Promise<IDBDatabase> | undefined;
function open() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("cuevest-explorer-v1", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("charts");
      request.result.createObjectStore("histories");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () => reject();
  }));
}

// Keep large histories outside sessionStorage, replacing each symbol in place.
export async function readSeries<K extends keyof Series>(
  store: K,
  symbols: string[],
) {
  const hits = new Map<string, Entry<Series[K]>>();
  if (!symbols.length) return hits;
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject();
      for (const symbol of symbols) {
        const request = tx.objectStore(store).get(symbol);
        request.onsuccess = () => {
          if (request.result) hits.set(symbol, request.result);
        };
      }
    });
  } catch {
    /* Treat unavailable storage as a cache miss. */
  }
  return hits;
}

export async function writeSeries<K extends keyof Series>(
  store: K,
  changed: Map<string, Entry<Series[K]>>,
) {
  if (!changed.size) return;
  try {
    const db = await open();
    const tx = db.transaction(store, "readwrite");
    for (const [symbol, entry] of changed)
      tx.objectStore(store).put(entry, symbol);
  } catch {
    /* The next visit can fetch missing entries. */
  }
}

export function missing<T>(
  rows: Stock[],
  cache: Map<string, Entry<T>>,
  field: "history_version" | "price_version",
) {
  return rows.filter((s) => cache.get(s.symbol)?.version !== s[field]);
}
