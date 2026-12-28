import test from "node:test";
import assert from "node:assert/strict";
import { cachedPage, rememberPage, fetchFeed } from "./feedCache.ts";

function page(version, ids, next = "") {
  return {
    version,
    next,
    items: ids.map((id) => ({
      id,
      title: "News",
      stamp: "2026-01-01T12:00:00Z",
      returns: [1, 3, 5, null, null],
      related: ["ABC"],
    })),
  };
}
test("tab storage restores the right ordered page and cursor within a bounded history", () => {
  let raw = "corrupted";
  globalThis.sessionStorage = {
    getItem: () => raw,
    setItem: (_, v) => {
      raw = v;
    },
  };
  try {
    assert.equal(cachedPage("q"), undefined);
    const data = page("1", [4, 3], "3");
    for (const key of ["old", "sector", "group", "q"]) rememberPage(key, data);
    assert.equal(cachedPage("old"), undefined);
    assert.deepEqual(cachedPage("q"), data);
    assert.equal(cachedPage("unknown"), undefined);
    rememberPage("q", page("2", [6, 4]));
    assert.deepEqual(cachedPage("group"), data);
    assert.equal(cachedPage("q").version, "2");
  } finally {
    delete globalThis.sessionStorage;
  }
});
test("an unchanged feed only checks the validator and keeps all loaded rows", async () => {
  const cached = page("v1", [1, 2, 3], "3");
  const requests = [];
  const result = await fetchFeed(
    async (q) => {
      requests.push(String(q));
      return { unchanged: true };
    },
    cached,
    "check",
    500,
  );
  assert.equal(result, cached);
  assert.deepEqual(requests, ["take=480&known=v1"]);
});
test("background refresh replaces changed rankings through the previous depth", async () => {
  const cached = page("v1", [1, 2, 3], "3");
  const requests = [];
  const result = await fetchFeed(
    async (q) => {
      requests.push(String(q));
      return q.has("before")
        ? page("v2", [2, 4], "4")
        : page("v2", [3, 1], "1");
    },
    cached,
    "check",
    0,
  );
  assert.deepEqual(result, page("v2", [3, 1, 2, 4], "4"));
  assert.deepEqual(requests, ["known=v1", "before=1&version=v2"]);
  assert.deepEqual(cached, page("v1", [1, 2, 3], "3"));
});
test("pagination resumes at the cached cursor and restarts on concurrent changes", async () => {
  const cached = page("v1", [1, 2], "2");
  const more = await fetchFeed(
    async (q) => {
      assert.equal(String(q), "version=v1&before=2");
      return page("v1", [3]);
    },
    cached,
    "more",
    0,
  );
  assert.deepEqual(more, page("v1", [1, 2, 3]));
  const queue = [
    { restart: true },
    page("v2", [3], "3"),
    { restart: true },
    page("v3", [5, 2]),
  ];
  const result = await fetchFeed(async () => queue.shift(), cached, "more", 0);
  assert.deepEqual(result, page("v3", [5, 2]));
});
test("manual refresh bypasses validation and partial failures retain the cached snapshot", async () => {
  const cached = page("v1", [1, 2], "2");
  await assert.rejects(
    fetchFeed(
      async (q) => {
        if (q.has("before")) throw Error("offline");
        assert.equal(String(q), "refresh=1");
        return page("v2", [4], "4");
      },
      cached,
      "refresh",
      0,
    ),
    /offline/,
  );
  assert.deepEqual(cached, page("v1", [1, 2], "2"));
});
