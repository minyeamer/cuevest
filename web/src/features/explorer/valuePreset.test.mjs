import test from "node:test";
import assert from "node:assert/strict";
import { valueRules } from "./valuePreset.ts";
import { satisfies, measure } from "./screening.ts";
import { prepare } from "./indicators.ts";

test("value screen requires low absolute correlation, prior drawdown and a sustained recent cross", () => {
  const rules = valueRules();
  const fn = prepare(rules[0]).run;
  assert.deepEqual(fn.benchmarks, [
    { field: "industry", group: "Semiconductors", days: 60 },
  ]);
  const accept = (r, price, days, spread) =>
    satisfies(rules, [r, price, days, spread], false);
  assert.ok(accept(-0.1, -10, 4, 1));
  assert.ok(accept(0.1, -20, 0, 1));
  assert.ok(!accept(-0.11, -15, 1, 2));
  assert.ok(!accept(0, -9.99, 0, 2));
  assert.ok(!accept(0, -10, 5, 1));
  assert.ok(!accept(0, -10, 1, -1));
  const d = {
    day: "D",
    closes: [90, ...Array(252).fill(80)],
    highs: [130, ...Array(252).fill(100)],
  };
  const [, drawdown, cross, spread] = rules.map((r) =>
    measure(r, { day: "D", c: 90 }, d),
  );
  assert.equal(drawdown, -10);
  assert.ok(accept(0, drawdown, cross, spread));
});
