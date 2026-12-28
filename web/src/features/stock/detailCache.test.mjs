import test from "node:test";
import assert from "node:assert/strict";
import { peek, syncDetail } from "./detailCache.ts";

test("reopening publishes cached data before checking revisions and keeps it on failure", async () => {
  const path = "events/AAPL?type=peers";
  const shown = [];
  const sync = (stamp, fetchValue = () => assert.fail("unexpected fetch")) =>
    syncDetail(path, stamp, new AbortController().signal, fetchValue, (value) =>
      shown.push(value),
    );
  await sync("1", async () => []);
  await sync(undefined);
  await sync("1");
  await sync(null);
  assert.deepEqual(shown, [[], [], [], []]);
  await assert.rejects(
    sync("2", async () => {
      throw Error("offline");
    }),
  );
  assert.equal(peek(path).version, "1");
  await sync("2", async () => ["earnings"]);
  assert.deepEqual(shown.slice(-2), [[], ["earnings"]]);
  assert.equal(peek("events/AAPL?type=news"), undefined);
  assert.equal(peek("events/MSFT?type=peers"), undefined);
});
test("late and aborted results cannot replace a newer chart", async () => {
  const path = "chart?full=1&s=ABC";
  const old = new AbortController();
  let resolve;
  const started = Promise.withResolvers();
  const pending = syncDetail(
    path,
    "1",
    old.signal,
    () => {
      started.resolve();
      return new Promise((done) => (resolve = done));
    },
    () => assert.fail("published after close"),
  );
  await started.promise;
  old.abort();
  await syncDetail(
    path,
    "2",
    new AbortController().signal,
    async () => [2],
    () => {},
  );
  resolve([1]);
  await pending;
  assert.deepEqual(peek(path), { version: "2", value: [2] });
});
test("cold fallback is revalidated once the manifest becomes available", async () => {
  const path = "markers/TSM";
  const sync = (version, value) =>
    syncDetail(
      path,
      version,
      new AbortController().signal,
      async () => value,
      () => {},
    );
  await sync(undefined, 1);
  assert.equal(peek(path), undefined);
  await sync(null, 2);
  await sync("3", 3);
  assert.equal(peek(path).value, 3);
});
