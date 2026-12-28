import type { Movement, Daily, Rate } from "./types";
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

// Cash is valued independently of the equity journal's stock cost basis.
// At equal minute precision, apply journal sales, manual entries in ID order,
// then journal buys. Same-minute manual conversions can have different rates.
export function valueAccount(
  data: Input,
  stockValue: number | null,
  won = true,
) {
  const latest = rateOn(data.rates, data.today);
  if (!latest) return null;
  const priority = (e: Movement) =>
    e.kind === "sell" ? 0 : e.kind === "buy" ? 2 : 1;
  const movements = [...data.cash].sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      (a.clock ?? "").localeCompare(b.clock ?? "") ||
      priority(a) - priority(b) ||
      (a.id ?? 0) - (b.id ?? 0),
  );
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
  let localCash = 0,
    units = 0,
    basis = 0,
    realized = 0,
    saleProfit = 0,
    fees = 0;
  let shortDay = "";
  const sales = new Map<number, number>();
  function applyThrough(day: string) {
    while (cursor < movements.length && movements[cursor].day <= day) {
      const e = movements[cursor++];
      const dollars = Number(e.amount),
        local = Number(e.krw ?? 0);
      const rate = rateOn(data.rates, e.day)!.rate;
      const amount = won ? dollars * rate + local : dollars + local / rate;
      localCash += local;
      if (dollars > 0) {
        basis += e.kind === "fx_buy" ? -local : dollars * rate;
      } else if (dollars < 0) {
        if (units + dollars < -1e-9) shortDay ||= e.day;
        if (!shortDay) {
          const consumed = (basis * -dollars) / units;
          const proceeds = e.kind === "fx_sell" ? local : -dollars * rate;
          const gain = proceeds - consumed;
          realized += gain;
          basis -= consumed;
          if (e.kind === "fx_sell") {
            saleProfit += gain;
            if (e.id) sales.set(e.id, gain);
          }
        }
      }
      units += dollars;
      if (Math.abs(units) < 1e-9) {
        units = 0;
        basis = 0;
      }
      switch (e.kind) {
        case "deposit":
          paid += amount;
          net += amount;
          break;
        case "withdrawal":
          withdrawn -= amount;
          net += amount;
          break;
        case "fee":
        case "tax":
          costs -= amount;
          break;
        case "dividend":
          dividends += amount;
          break;
        case "buy":
        case "sell":
          tradeCash += dollars;
          break;
        case "fx_buy":
        case "fx_sell":
          fees += Number(e.commission);
          break;
      }
    }
  }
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
    const scale = won ? fx.rate : 1;
    const convert = (v: number | null) => (v == null ? null : v * scale);
    const cash = won
      ? d.cash * scale + localCash
      : d.cash + localCash / fx.rate;
    const value = d.stocks == null ? null : cash + d.stocks * scale;
    let factor = null;
    if (value != null && d.stocks != null) {
      mark(d.stocks, scale);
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
      cash,
      negative: d.cash < 0 || localCash < -1e-7,
      stocks: convert(d.stocks),
      sp500: convert(d.sp500),
      nasdaq100: convert(d.nasdaq100),
    });
  }
  applyThrough(data.today);
  const dollars = data.cash[0]?.balance ?? 0;
  const local = data.cash[0]?.won_balance ?? localCash;
  const cash = won
    ? dollars * latest.rate + local
    : dollars + local / latest.rate;
  const scale = won ? latest.rate : 1;
  if (stockValue != null) mark(stockValue, scale);
  const stocks = stockValue == null ? null : stockValue * scale;
  const profit = stocks == null ? null : stocks + cash - net;
  const exchange =
    profit == null ? null : profit - priceProfit - dividends + costs;
  const fxCash = shortDay
    ? null
    : {
        average: units > 0 ? basis / units : null,
        realized,
        saleProfit,
        unrealized: dollars * latest.rate - basis,
        sales,
      };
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
    fees,
    shortDay,
    fxCash,
  };
}
export type Account = NonNullable<ReturnType<typeof valueAccount>>;

// Retain derived values across remounts without pinning old histories.
type Valuation = {
  cash: Movement[];
  rates: Rate[];
  today: string;
  stockValue: number | null;
  result: Account | null;
};
const accounts = new WeakMap<Daily[], Map<boolean, Valuation>>();
export function cachedAccount(
  data: Input,
  stockValue: number | null,
  won: boolean,
) {
  const { history, cash, rates, today } = data;
  const variants = accounts.get(history) ?? new Map<boolean, Valuation>();
  const hit = variants.get(won);
  if (
    hit &&
    hit.rates === rates &&
    hit.cash === cash &&
    hit.today === today &&
    hit.stockValue === stockValue
  )
    return hit.result;
  const result = valueAccount(data, stockValue, won);
  variants.set(won, { cash, rates, today, stockValue, result });
  accounts.set(history, variants);
  return result;
}
