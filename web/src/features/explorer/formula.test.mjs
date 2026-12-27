import test from "node:test";
import assert from "node:assert/strict";
import { catalog, compile } from "./formula.ts";
const s = { day: "2026-12-24" };
const d = {
  day: s.day,
  closes: Array.from({ length: 40 }, (_, i) => 100 - i),
  metrics: { peTTM: 20, pb: 3 },
};
const calc = (x) => compile(x)(s, d);
test("MA prices, gaps and custom arithmetic share screening measurements", () => {
  assert.equal(calc("MA(12) - MA(26)"), 7);
  assert.equal(calc("ma(20)"), 90.5);
  assert.ok(
    Math.abs(calc("MA_GAP(20)") - calc("(CLOSE / MA(20)-1)*100")) < 1e-8,
  );
  assert.equal(calc("EMA(12)-EMA(26)"), calc("MACD"));
  assert.equal(calc("-PER+PBR*2.5"), -12.5);
  assert.equal(calc("-(PER + PBR) / 2"), -11.5);
});
test("invalid and missing results are not zero", () => {
  for (const x of ["MA(41)", "1/0", "1/(2/0)", "ROE*0", "GOLD(5,20,3)"])
    assert.equal(calc(x), null, x);
  for (const x of [
    "",
    "MA",
    "MA(0)",
    "MA(253)",
    "MA(1.5)",
    "MA(-1)",
    "MA(2,3)",
    "1;2",
    "MA(20).x",
    "(1+2",
    "PER()()",
    "unknown",
    "SPREAD(20,5)",
    "1".repeat(241),
  ])
    assert.throws(() => compile(x), x);
});
test("guide entries are unique and compile", () => {
  assert.equal(new Set(catalog.map((x) => x.name)).size, catalog.length);
  for (const x of catalog) compile(x.example);
});
