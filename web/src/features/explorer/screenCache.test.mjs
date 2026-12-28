import test from "node:test";
import assert from "node:assert/strict";
import {
  applyChanges,
  missing,
  readSeries,
  storedRows,
  writeSeries,
  writeTab,
} from "./screenCache.ts";

const apple = {
  symbol: "AAPL",
  version: "1",
  price_version: "p",
  history_version: "h",
  indices: "NDX",
  cap: 200,
};
const beta = { ...apple, symbol: "B", cap: 100 };

test("empty deltas keep references, while additions, deletions and cap changes reorder only the affected quotes", () => {
  const rows = [apple, beta];
  assert.equal(applyChanges(rows, []), rows);
  const changed = { ...beta, cap: 300, version: "2" };
  const result = applyChanges(rows, [
    { ticker: "B", stock: changed },
    { ticker: "NEW", stock: { ...apple, symbol: "NEW", cap: null } },
  ]);
  assert.deepEqual(
    result.map((r) => r.symbol),
    ["B", "AAPL", "NEW"],
  );
  assert.equal(result[1], apple);
  assert.deepEqual(
    applyChanges(result, [{ ticker: "B", stock: null }]),
    result.slice(1),
  );
});

test("same-session price corrections invalidate charts and history independently of financial updates", () => {
  const prices = new Map([
    ["AAPL", { version: "p" }],
    ["B", { version: "p" }],
  ]);
  const history = new Map([
    ["AAPL", { version: "h" }],
    ["B", { version: "h" }],
  ]);
  const financial = { ...apple, history_version: "h2" };
  const correction = { ...beta, price_version: "p2", history_version: "h2" };
  assert.deepEqual(missing([financial, correction], prices, "price_version"), [
    correction,
  ]);
  assert.deepEqual(
    missing([financial, correction], history, "history_version"),
    [financial, correction],
  );
  assert.deepEqual(missing([apple, beta], history, "history_version"), []);
});

test("tab snapshots survive navigation and ignore broken or unavailable storage", async () => {
  let raw = "invalid";
  globalThis.sessionStorage = {
    getItem: () => raw,
    setItem: (_, v) => {
      raw = v;
    },
  };
  try {
    assert.deepEqual(storedRows(), []);
    writeTab("rows", [apple, beta]);
    assert.deepEqual(storedRows(), [apple, beta]);
    writeTab("rows", [{ symbol: "AAPL" }]);
    assert.deepEqual(storedRows(), []);
  } finally {
    delete globalThis.sessionStorage;
  }
  assert.deepEqual(storedRows(), []);
  assert.doesNotThrow(() => writeTab("rows", [apple]));
  assert.equal((await readSeries("charts", ["AAPL"])).size, 0);
  await writeSeries("charts", new Map([["AAPL", { value: [], version: "p" }]]));
});
