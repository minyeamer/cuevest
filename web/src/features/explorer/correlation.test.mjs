import test from "node:test";
import assert from "node:assert/strict";
import { correlations } from "./correlation.ts";
import { compile } from "./formula.ts";
import { formulaRule, prepare } from "./indicators.ts";
import { matches } from "./screening.ts";
import { validLayout } from "./columnLayout.ts";

const dates = ["05", "04", "03", "02", "01"];
const rows = ["A", "A2", "B", "C"].map((symbol, i) => ({
  symbol,
  day: dates[0],
  cik: i < 2 ? "issuer" : symbol,
  sector: i < 3 ? "Tech" : "Energy",
  industry: i < 2 ? "Chips" : "Other",
}));
const history = (moves) => ({
  dates,
  day: dates[0],
  closes: moves.reduce((xs, m) => [xs[0] * (1 + m / 100), ...xs], [100]),
});
const a = history([1, -1, 1, -1]);
const b = history([-1, 1, -1, 1]);
const source = 'CORR_SECTOR("Tech", 4)';
function evaluate(expr, symbol, other = a) {
  const items = { A: a, A2: a, B: b, C: other };
  const fn = compile(expr);
  const lookup = correlations(rows, (s) => items[s], fn.benchmarks);
  return fn(
    rows.find((s) => s.symbol === symbol),
    {
      ...items[symbol],
      correlations: lookup.get(symbol),
    },
  );
}
test("exclude the issuer and weight each company once", () => {
  assert.equal(evaluate(source, "A"), -1);
  assert.equal(evaluate(source, "C"), null);
  assert.equal(evaluate('CORR_INDUSTRY("Chips", 4)', "A"), null);
  assert.equal(evaluate('CORR_INDUSTRY("Chips", 4) * 2', "C"), 2);
});
test("missing sessions and flat series cannot qualify as low correlation", () => {
  const expr = 'CORR_INDUSTRY("Chips", 4)';
  assert.equal(
    evaluate(expr, "C", { ...a, dates: ["05", "03", "02", "01", "00"] }),
    null,
  );
  assert.equal(evaluate(expr, "C", history([0, 0, 0, 0])), null);
  assert.throws(() => compile('CORR_SECTOR("Tech", 1)'));
  assert.throws(() => compile('CORR_SECTOR("Tech", 253)'));
  const column = { name: "tech", source: expr };
  assert.ok(validLayout({ hidden: [], extra: [column] }));
  const rule = { ...formulaRule(column), op: "between", a: "-0.1", b: "0.1" };
  assert.equal(prepare(rule).run.benchmarks[0].group, "Chips");
  assert.ok(matches(rule, evaluate(expr, "C", history([1, 1, -1, -1]))));
  assert.ok(!matches(rule, null));
});

test("stock, watchlist and funded portfolio returns share the date window", () => {
  const items = { A: a, A2: a, B: b, C: a };
  const group = { id: 7, name: "test", symbols: ["A", "B"] };
  const portfolio = new Map([
    ["01/02", 0.01],
    ["02/03", -0.01],
    ["03/04", 0.01],
    ["04/05", -0.01],
  ]);
  function run(source, symbol = "A") {
    const fn = compile(source);
    const values = correlations(
      rows,
      (s) => items[s],
      fn.benchmarks,
      [group],
      portfolio,
    );
    return fn(
      rows.find((s) => s.symbol === symbol),
      { ...items[symbol], correlations: values.get(symbol) },
    );
  }
  assert.equal(run('CORR_STOCK("b",4)'), -1);
  assert.equal(run('CORR_STOCK("A",4)'), 1);
  assert.equal(run('CORR_WATCHLIST("7",4)'), -1);
  group.symbols = ["A2"];
  assert.equal(run('CORR_WATCHLIST("7",4)'), null);
  assert.equal(run('CORR_WATCHLIST("7",4)', "C"), 1);
  assert.equal(run('CORR_WATCHLIST("8",4)'), null);
  assert.equal(run("CORR_PORTFOLIO(4)"), 1);
  portfolio.delete("02/03");
  assert.equal(run("CORR_PORTFOLIO(4)"), null);
  assert.equal(run("CORR_PORTFOLIO(2)"), 1);
});
