import assert from "node:assert/strict";
import test from "node:test";
import { mergeReport, reportQuery } from "./reportCache.ts";
import { cachedAccount } from "./currency.ts";

const today = "2025-01-10";
const data = {
  positions: [],
  rates: [{ day: today, rate: 1200 }],
  history: [],
  cash: [],
  stats: [],
  symbols: [],
};
const versions = Object.fromEntries(Object.keys(data).map((k) => [k, "1"]));
const report = mergeReport(undefined, { ...data, today, versions });
test("an unchanged response preserves the report, account and chart references", () => {
  const cached = cachedAccount(report, 100, true);
  const next = mergeReport(report, { today, versions });
  assert.equal(next, report);
  assert.equal(cachedAccount(next, 100, true), cached);
  assert.notEqual(cachedAccount(next, 100, false), cached);
  const stats = mergeReport(report, {
    today,
    versions: { ...versions, stats: "2" },
    stats: [],
  });
  assert.equal(cachedAccount(stats, 100, true), cached);
  assert.notEqual(stats.stats, report.stats);
});
test("FX changes keep the price history and revalue the account", () => {
  const cached = cachedAccount(report, 100, true);
  const next = mergeReport(report, {
    today,
    versions: { ...versions, rates: "2" },
    rates: [{ day: today, rate: 1250 }],
  });
  assert.equal(next.history, report.history);
  assert.equal(next.positions, report.positions);
  assert.equal(cached.stocks, 120000);
  assert.equal(cachedAccount(next, 100, true).stocks, 125000);
});
test("a missing section cannot mark a stale history as current", () => {
  assert.throws(() =>
    mergeReport(report, { today, versions: { ...versions, history: "2" } }),
  );
  assert.throws(() => mergeReport(undefined, { today, versions }));
  assert.equal(report.versions.history, "1");
});
test("different realized performance filters use separate requests", () => {
  const base = { symbol: "", from: "", to: "", bucket: "month" };
  for (const patch of [
    { symbol: "AAA" },
    { from: today },
    { to: today },
    { bucket: "day" },
  ])
    assert.notEqual(reportQuery(base), reportQuery({ ...base, ...patch }));
});
