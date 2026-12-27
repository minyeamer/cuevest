// Run with Node 24+ using node --test scripts/currency.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { valueAccount, rateOn } from "../web/currency.ts";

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
  const r = valueAccount(input, 0);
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
  assert.equal(valueAccount({ ...input, rates: rates.slice(1) }, 0), null);
  assert.equal(valueAccount({ ...input, rates: [] }, 0), null);
});
test("Missing close preserves intermediate flows and the index series", () => {
  const r = valueAccount(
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
  const r = valueAccount(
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

const fxEvent = (
  id,
  day,
  kind,
  amount,
  krw,
  commission,
  balance,
  won_balance,
) => ({
  ...movement(day, kind, amount, balance),
  id,
  krw: String(krw),
  commission: String(commission),
  won_balance,
  clock: "09:00",
});
const dual = {
  rates,
  today: c,
  cash: [
    fxEvent(4, c, "fx_sell", -50, 64900, 100, 150, 354600),
    fxEvent(3, b, "fx_buy", 100, -110200, 200, 200, 289700),
    fxEvent(2, a, "fx_buy", 100, -100100, 100, 100, 399900),
    fxEvent(1, a, "deposit", 0, 500000, 0, 100, 399900),
  ],
  history: [day(a, 0, 100), day(b, 0, 200), day(c, 0, 150)],
};
test("Conversion costs enter average basis and net proceeds exactly once", () => {
  const r = valueAccount(dual, 0);
  assert.equal(r.cash, 534600);
  assert.equal(r.net, 500000);
  assert.equal(r.fees, 400);
  assert.equal(r.fxCash.average, 1051.5);
  assert.equal(r.fxCash.realized, 12325);
  assert.equal(r.fxCash.sales.get(4), 12325);
  assert.equal(r.fxCash.unrealized, 22275);
  assert.equal(r.fxCash.realized + r.fxCash.unrealized, r.exchange);
  assert.equal(r.profit, 34600);
  assert.equal(r.history[0].factor, 499900 / 500000);
  assert.equal(r.history[1].factor, 509700 / 499900);
  const usd = valueAccount(dual, 0, false);
  assert.equal(usd.cash, 445.5);
  assert.equal(usd.net, 500);
  assert.equal(usd.profit, -54.5);
  assert.equal(usd.fxCash.average, 1051.5);
});
test("Full conversion clears basis, then a new purchase starts fresh", () => {
  const sold = fxEvent(5, c, "fx_sell", -150, 180000, 0, 0, 534600);
  const flat = valueAccount(
    { ...dual, cash: [sold, ...dual.cash], history: [] },
    0,
  );
  assert.equal(flat.fxCash.average, null);
  assert.equal(flat.fxCash.unrealized, 0);
  assert.equal(flat.fxCash.realized, 34600);
  const next = fxEvent(6, c, "fx_buy", 100, -125000, 0, 100, 409600);
  assert.equal(
    valueAccount({ ...dual, cash: [next, sold, ...dual.cash], history: [] }, 0)
      .fxCash.average,
    1250,
  );
});
test("Buying stock consumes cash basis and selling stock acquires new dollars at spot", () => {
  const buy = {
    ...movement(b, "buy", -100, 0),
    clock: "10:00",
    won_balance: 399900,
  };
  const sell = {
    ...movement(c, "sell", 120, 120),
    clock: "11:00",
    won_balance: 399900,
  };
  const r = valueAccount(
    {
      ...dual,
      cash: [sell, buy, ...dual.cash.slice(2)],
      history: [day(a, 0, 100), day(b, 100, 0), day(c, 0, 120)],
    },
    0,
  );
  assert.equal(r.fxCash.average, 1200);
  assert.equal(r.fxCash.realized, 9900);
  assert.equal(r.fxCash.saleProfit, 0);
  assert.equal(r.price, 24000);
  assert.equal(r.exchange, 19900);
});
test("Insufficient USD prevents misleading moving averages", () => {
  const r = valueAccount({ ...dual, cash: dual.cash.slice(0, 1) }, 0);
  assert.equal(r.shortDay, c);
  assert.equal(r.fxCash, null);
});
