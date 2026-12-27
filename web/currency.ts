import type { Movement } from "./Cash";
import type { Daily } from "./Performance";

export type Rate = { day: string; rate: number };
type Input = {
  history: Daily[];
  cash: Movement[];
  rates: Rate[];
  today: string;
};

// The API returns rates oldest first. Never use a later observation for a
// missing day, including weekends and the pre-funding chart baseline.
export function rateOn(rates: Rate[], day: string): Rate | undefined {
  let lo = 0,
    hi = rates.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (rates[mid].day <= day) lo = mid + 1;
    else hi = mid;
  }
  return rates[lo - 1];
}

export function inWon(data: Input, stockValue: number | null) {
  const latest = rateOn(data.rates, data.today);
  if (!latest) return null;
  const movements = [...data.cash].sort((a, b) => a.day.localeCompare(b.day));
  if (movements.length && !rateOn(data.rates, movements[0].day)) return null;

  let cursor = 0,
    paid = 0,
    withdrawn = 0,
    net = 0,
    dividends = 0,
    costs = 0;
  let tradeCash = 0,
    previousStockProfit = 0,
    priceProfit = 0,
    previousValue = 0;
  function applyThrough(day: string) {
    while (cursor < movements.length && movements[cursor].day <= day) {
      const e = movements[cursor++];
      const dollars = Number(e.amount);
      const won = dollars * rateOn(data.rates, e.day)!.rate;
      switch (e.kind) {
        case "deposit":
          paid += won;
          net += won;
          break;
        case "withdrawal":
          withdrawn -= won;
          net += won;
          break;
        case "fee":
        case "tax":
          costs -= won;
          break;
        case "dividend":
          dividends += won;
          break;
        case "buy":
        case "sell":
          tradeCash += dollars;
          break;
      }
    }
  }
  // Stock value plus all signed trade proceeds equals cumulative realized
  // and unrealized dollar P&L. Translate each increment at its closing rate.
  function mark(stocks: number, rate: number) {
    const profit = stocks + tradeCash;
    priceProfit += (profit - previousStockProfit) * rate;
    previousStockProfit = profit;
  }
  const history: Daily[] = [];
  for (const d of data.history) {
    const fx = rateOn(data.rates, d.day);
    if (!fx) continue;
    applyThrough(d.day);
    const convert = (v: number | null) => (v == null ? null : v * fx.rate);
    const value = convert(d.value);
    let factor = null;
    if (value != null && d.stocks != null) {
      mark(d.stocks, fx.rate);
      const start = previousValue + paid,
        end = value + withdrawn;
      if (start > 0 && end >= 0) factor = end / start;
      else if (start === 0 && end === 0) factor = 1;
      paid = withdrawn = 0;
      previousValue = value;
    }
    history.push({
      ...d,
      fx,
      value,
      factor,
      cash: d.cash * fx.rate,
      stocks: convert(d.stocks),
      sp500: convert(d.sp500),
      nasdaq100: convert(d.nasdaq100),
    });
  }
  // Current balances can include activity later than the last available close.
  applyThrough(data.today);
  const cash = (data.cash[0]?.balance ?? 0) * latest.rate;
  if (stockValue != null) mark(stockValue, latest.rate);
  const stocks = stockValue == null ? null : stockValue * latest.rate;
  const profit = stocks == null ? null : stocks + cash - net;
  const exchange =
    profit == null ? null : profit - priceProfit - dividends + costs;
  return {
    history,
    latest,
    cash,
    stocks,
    net,
    profit,
    price: stocks == null ? null : priceProfit,
    exchange,
    dividends,
    costs,
  };
}
export type Won = NonNullable<ReturnType<typeof inWon>>;
