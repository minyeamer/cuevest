export type Section =
  | "chart"
  | "finance"
  | "peers"
  | "actions"
  | "markers"
  | "events"
  | "news"
  | "competitors";
type Entry<T> = { version: string | null; value: T };
const recent = new Map<string, Entry<unknown>>();

export function peek<T>(path: string) {
  return recent.get(path) as Entry<T> | undefined;
}

function remember<T>(path: string, entry: Entry<T>) {
  recent.delete(path);
  recent.set(path, entry);
  if (recent.size > 192) recent.delete(recent.keys().next().value!);
}

// Never persist annotations, peer preferences or potentially edited articles.
function persistent(path: string) {
  return /^(chart\?full=1&s=|finance\/|actions\/)/.test(path);
}
let connection: Promise<IDBDatabase> | undefined;
function open() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("cuevest-stock-detail-v1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("public");
    req.onsuccess = () => resolve(req.result);
    req.onerror = req.onblocked = () => reject();
  }));
}
async function read<T>(path: string) {
  if (!persistent(path)) return;
  try {
    const db = await open();
    return await new Promise<Entry<T> | undefined>((resolve, reject) => {
      const req = db.transaction("public").objectStore("public").get(path);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject();
    });
  } catch {
    /* Storage may be disabled. */
  }
}
async function write<T>(path: string, entry: Entry<T>) {
  if (!persistent(path) || entry.version === null) return;
  try {
    const db = await open();
    db.transaction("public", "readwrite")
      .objectStore("public")
      .put(entry, path);
  } catch {
    /* Memory caching still works. */
  }
}

export async function syncDetail<T>(
  path: string,
  version: string | null | undefined,
  signal: AbortSignal,
  fetchValue: () => Promise<T>,
  publish: (value: T) => void,
) {
  if (!path) return;
  const cached = peek<T>(path) ?? (await read<T>(path));
  if (signal.aborted) return;
  if (cached) {
    remember(path, cached);
    publish(cached.value);
    // A failed version check should not fan out into full refreshes.
    if (!version || cached.version === version) return;
  }
  if (version === undefined) return;
  const value = await fetchValue();
  if (signal.aborted) return;
  const entry = { value, version };
  remember(path, entry);
  publish(value);
  void write(path, entry);
}
