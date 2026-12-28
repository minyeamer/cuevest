import type { Story } from "../../shared/news/story";

export type Page = { items: Story[]; next: string; version: string };
type Reply = Page | { unchanged: true } | { restart: true };
type Entry = { key: string; page: Page };
const storageKey = "cuevest:news:v1";

function entries(): Entry[] {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]");
    return value.filter(
      ({ key, page }: Entry) =>
        typeof key === "string" &&
        typeof page?.version === "string" &&
        typeof page.next === "string" &&
        Array.isArray(page.items) &&
        page.items.every(
          (i: Story) =>
            i &&
            typeof i.id === "number" &&
            typeof i.title === "string" &&
            Number.isFinite(Date.parse(i.stamp)) &&
            Array.isArray(i.returns) &&
            Array.isArray(i.related),
        ),
    );
  } catch {
    return [];
  }
}

export function cachedPage(key: string) {
  return entries().find((entry) => entry.key === key)?.page;
}

// Keep complete prefixes and matching cursors. Never truncate in the middle of a batch.
export function rememberPage(key: string, page: Page) {
  const recent = entries()
    .filter((e) => e.key !== key)
    .slice(0, 2);
  const next = [{ key, page }, ...recent];
  while (next.length) {
    try {
      const encoded = JSON.stringify(next);
      if (encoded.length <= 1500000) {
        sessionStorage.setItem(storageKey, encoded);
        return;
      }
    } catch {
      // Drop older results on quota errors. Browsing still works without storage.
    }
    next.pop();
  }
}

export type Intent = "check" | "more" | "refresh";
export async function fetchFeed(
  request: (query: URLSearchParams) => Promise<Reply>,
  cached: Page | undefined,
  intent: Intent,
  minimum: number,
): Promise<Page> {
  const target = Math.max(minimum, cached?.items.length ?? 0);
  function prefix() {
    const query = new URLSearchParams();
    if (target > 24) query.set("take", String(Math.min(480, target)));
    return query;
  }
  const params = intent === "more" ? new URLSearchParams() : prefix();
  if (intent === "refresh") params.set("refresh", "1");
  if (cached && intent === "check") params.set("known", cached.version);
  if (cached && intent === "more") {
    params.set("version", cached.version);
    params.set("before", cached.next);
  }
  const response = await request(params);
  if ("unchanged" in response && cached) return cached;
  if (
    "items" in response &&
    cached &&
    intent === "more" &&
    cached.version === response.version
  ) {
    return { ...response, items: [...cached.items, ...response.items] };
  }
  // Rebuild offscreen. A version change during pagination must not mix rankings.
  let first = response;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!("items" in first)) first = await request(prefix());
    if (!("items" in first)) break;
    const batch: Page = { ...first, items: [...first.items] };
    while (batch.next && batch.items.length < target) {
      const more = await request(
        new URLSearchParams({ before: batch.next, version: batch.version }),
      );
      if (!("items" in more) || more.version !== batch.version) {
        first = { restart: true };
        break;
      }
      if (more.next === batch.next || (!more.items.length && more.next))
        throw Error("Invalid cursor");
      batch.items.push(...more.items);
      batch.next = more.next;
    }
    if ("items" in first) return batch;
  }
  throw Error("News changed during refresh");
}
