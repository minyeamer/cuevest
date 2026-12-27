import test from "node:test";
import assert from "node:assert/strict";
import { rule, measure, valid, matches, labels } from "./screening.ts";
const s = { day: "2026-11-02", cap: 1e10 };
const d = {
  day: s.day,
  closes: [120, 100, 80, 75, 75],
  opening: 110,
  volumes: [400, 100, 300],
  highs: [125, 110, 95],
  lows: [110, 95, 70],
  high52: 150,
  low52: 60,
  metrics: { pb: 0 },
};
const value = (k, n = 2) => measure({ ...rule(k), n }, s, d);
test("compare latest close to independent baselines", () => {
  assert.equal(value("change"), 50);
  assert.equal(value("relative"), 2);
  assert.equal(value("average"), 200);
  assert.equal(value("high52"), -20);
  assert.equal(value("low52"), 100);
  assert.equal(value("gap"), 10);
  assert.equal(value("ma", 3), 20);
  assert.equal(value("rsi"), 100);
  assert.ok(Math.abs(value("atr") - ((25 + 30) / 2 / 120) * 100) < 1e-8);
  assert.equal(value("streak"), 3);
  assert.equal(value("cap"), 100);
});
test("missing data, invalid periods and mismatched sessions do not become zero", () => {
  assert.equal(value("pb"), 0);
  assert.equal(value("peTTM"), null);
  assert.equal(value("relative", 3), null);
  assert.equal(value("change", 5), null);
  assert.equal(value("ma", 0), null);
  assert.equal(measure(rule("price"), { day: "old" }, d), null);
  assert.equal(valid(rule("pb", "4", "between", "2")), false);
  assert.equal(valid(rule("pb", "", "gte")), false);
  const r = rule("change", "-2", "between", "2");
  assert.deepEqual(
    [null, -3, -2, 0, 2, 3].map((v) => matches(r, v)),
    [false, false, true, true, true, false],
  );
});
test("crosses require a transition within the requested sessions", () => {
  const r = { ...rule("gold"), n: 1, slow: 2, days: 2 };
  const calc = (closes, key = "gold", days = 2) =>
    measure({ ...r, key, days }, s, { ...d, closes });
  assert.equal(calc([4, 3, 2, 3]), 1);
  assert.equal(calc([4, 3, 2, 3], "gold", 1), null);
  assert.equal(calc([4, 3, 2, 1]), null);
  assert.equal(calc([2, 3, 3], "death"), 0);
  assert.equal(calc([4, 3]), null);
  assert.equal(valid({ ...r, slow: 1 }), false);
});
test("every indicator has a usable default rule", () => {
  for (const k of Object.keys(labels)) assert.ok(valid(rule(k)), k);
});
import { satisfies } from "./screening.ts";
test("all is neutral even in OR and MA range includes both endpoints", () => {
  const a = rule("pb"),
    r = rule("ma", "-5", "between", "0");
  assert.equal(satisfies([a], [null], true), true);
  assert.equal(satisfies([a, r], [null, 1], true), false);
  assert.equal(satisfies([a, r], [null, -5], false), true);
  assert.equal(satisfies([a, r], [null, 0], false), true);
  assert.equal(satisfies([a, r], [null, null], false), false);
});
