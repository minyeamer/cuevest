// Run with Node 24+ using node --test scripts/currency.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { inWon, rateOn } from "../web/currency.ts";

const a = "2025-01-03",
  b = "2025-01-06",
  c = "2025-01-07";
const rates = [
  { day: a, rate: 1000 },
  { day: b, rate: 1100 },
  { day: c, rate: 1200 },
];
const movement = (day, kind, amount, balance) => ({
  day,
  kind,
  amount: String(amount),
  balance,
});
const day = (day, stocks, cash) => ({
  day,
  stocks,
  cash,
  value: stocks == null ? null : stocks + cash,
  sp500: 100,
  nasdaq100: null,
});
const input = {
  rates,
  today: c,
  cash: [
    movement(c, "sell", 110, 1068),
    movement(b, "tax", -2, 958),
    movement(b, "dividend", 10, 960),
    movement(b, "withdrawal", -50, 950),
    movement(b, "deposit", 100, 1000),
    movement(a, "buy", -100, 900),
    movement(a, "deposit", 1000, 1000),
  ],
  history: [day(a, 100, 900), day(b, 110, 958), day(c, 0, 1068)],
};
test("Daily price gains, FX on cash and equity, income, and costs reconcile", () => {
  const r = inWon(input, 0);
  assert.equal(r.cash, 1068 * 1200);
  assert.equal(r.net, 1000000 + 50 * 1100);
  assert.equal(r.price, 10 * 1100);
  assert.equal(r.exchange, 1000 * 100 + 1068 * 100);
  assert.equal(r.dividends, 11000);
  assert.equal(r.costs, 2200);
  assert.equal(r.profit, r.price + r.exchange + r.dividends - r.costs);
  assert.equal(r.history[1].factor, (1118 * 1100) / (1000000 + 110000));
  assert.equal(r.history[2].factor, 1200 / 1100);
  assert.equal(r.history[2].sp500, 120000);
  assert.equal(r.history[1].nasdaq100, null);
  assert.equal(input.history[2].value, 1068);
});
test("No lookahead and no default conversion for missing history", () => {
  assert.equal(rateOn(rates, "2025-01-05").day, a);
  assert.equal(inWon({ ...input, rates: rates.slice(1) }, 0), null);
  assert.equal(inWon({ ...input, rates: [] }, 0), null);
});
test("Missing close preserves intermediate flows and the index series", () => {
  const r = inWon(
    {
      ...input,
      history: [day(a, 100, 900), day(b, null, 958), day(c, 0, 1068)],
    },
    0,
  );
  assert.equal(r.history[1].value, null);
  assert.equal(r.history[1].sp500, 110000);
  assert.equal(
    r.history[2].factor,
    (1068 * 1200 + 50 * 1100) / (1000000 + 110000),
  );
  assert.equal(r.price, 10 * 1200);
});
test("Weekend funding earns only the subsequent FX movement", () => {
  const r = inWon(
    {
      rates,
      today: b,
      cash: [movement("2025-01-05", "deposit", 100, 100)],
      history: [day(a, 0, 0), day(b, 0, 100)],
    },
    0,
  );
  assert.equal(r.exchange, 10000);
  assert.equal(r.price, 0);
  assert.equal(r.history[1].factor, 1.1);
});
