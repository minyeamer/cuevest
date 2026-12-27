import test from "node:test";
import assert from "node:assert/strict";
import { displayValue, formulaRule, prepare } from "./indicators.ts";
import { satisfies } from "./screening.ts";
test("automatic formats retain percentage points including tiny negative gaps", () => {
  const c = { source: "ma_gap(20)" };
  assert.equal(displayValue(-0.0054, c), "-0.0054%");
  assert.equal(displayValue(0.6563, { ...c, digits: 2 }), "0.66%");
  assert.equal(displayValue(0, { source: "ROE" }), "0%");
  assert.equal(
    displayValue(4, { source: "MA(5)-MA(10)", format: "percent", digits: 2 }),
    "4.00%",
  );
  assert.equal(displayValue(null, c), "—");
});
test("formula filters copy expressions and compare unrounded numeric results", () => {
  const col = { name: "gap", source: "MA(1)-MA(2)", digits: 0 };
  const r = { ...formulaRule(col), a: "0.3", op: "gte" };
  col.source = "PER";
  const v = prepare(r).run({ day: "a" }, { day: "a", closes: [101, 100.2] });
  assert.ok(satisfies([r], [v], false));
  assert.ok(!satisfies([r], [null], true));
  assert.ok(prepare(formulaRule({ source: "MA(999)" })).error);
});
