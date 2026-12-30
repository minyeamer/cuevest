import type { Stock } from "../../shared/market";
import type { History } from "./screening";

export type Group = { id: number; name: string; symbols: string[] };
export type Comparisons = {
  lists: Group[];
  portfolio?: Map<string, number>;
  requestPortfolio: (active: boolean) => void;
  portfolioError: boolean;
  retryPortfolio: () => void;
};
export type Benchmark = {
  field: "sector" | "industry" | "stock" | "watchlist" | "portfolio";
  group: string;
  days: number;
};
export const correlationPattern =
  /^CORR_(?:(SECTOR|INDUSTRY|STOCK|WATCHLIST)\s*\(\s*"([^"\n]+)"\s*,\s*(\d*)\s*\)|PORTFOLIO\s*\(\s*(\d*)\s*\))/i;
export function parseBenchmark(source: string): Benchmark | undefined {
  const match = correlationPattern.exec(source);
  if (!match) return;
  if (!match[1])
    return { field: "portfolio", group: "USD", days: Number(match[4]) };
  const field = match[1].toLowerCase() as Benchmark["field"];
  return {
    field,
    group: field === "stock" ? match[2].trim().toUpperCase() : match[2],
    days: Number(match[3]),
  };
}
export function expression({ field, group, days }: Benchmark) {
  if (field === "portfolio") return `CORR_PORTFOLIO(${days || ""})`;
  return `CORR_${field.toUpperCase()}("${group}", ${days || ""})`;
}
type Returns = (number | undefined)[];
function pearson(stock: Returns, peers: Returns, days: number) {
  let x = 0,
    y = 0,
    xx = 0,
    yy = 0,
    xy = 0;
  for (let i = 0; i < days; i++) {
    const a = stock[i],
      b = peers[i];
    if (a == null || b == null) return null;
    const dx = a - x,
      dy = b - y;
    x += dx / (i + 1);
    y += dy / (i + 1);
    xx += dx * (a - x);
    yy += dy * (b - y);
    xy += dx * (b - y);
  }
  if (xx <= 1e-25 || yy <= 1e-25) return null;
  return Number(Math.min(1, Math.max(-1, xy / Math.sqrt(xx * yy))).toFixed(10));
}

export function correlations(
  rows: Stock[],
  get: (symbol: string) => History | undefined,
  benchmarks: Benchmark[],
  lists: Group[] = [],
  portfolio?: Map<string, number>,
) {
  const result = new Map<string, Record<string, number | null>>();
  if (!benchmarks.length) return result;
  const days = Math.max(...benchmarks.map((b) => b.days));
  // Align by session before computing returns so missing quotes never bridge a gap.
  const dates = new Set<string>();
  for (const s of rows)
    for (const day of get(s.symbol)?.dates?.slice(0, days + 1) ?? [])
      dates.add(day);
  const calendar = [...dates]
    .sort()
    .reverse()
    .slice(0, days + 1);
  if (calendar.length < 3) return result;
  const returns = new Map<string, Returns>();
  for (const s of rows) {
    const h = get(s.symbol);
    if (!h?.dates || h.day !== s.day) continue;
    const prices = new Map(
      h.dates.slice(0, days + 1).map((d, i) => [d, h.closes[i]]),
    );
    returns.set(
      s.symbol,
      calendar.slice(1).map((d, i) => {
        const a = prices.get(calendar[i]),
          b = prices.get(d);
        return a && b && a > 0 && b > 0 ? a / b - 1 : undefined;
      }),
    );
    result.set(s.symbol, {});
  }
  for (const [key, b] of new Map(benchmarks.map((b) => [expression(b), b]))) {
    const { field, group } = b;
    if (field === "stock" || field === "portfolio") {
      const target =
        field === "stock"
          ? returns.get(group)
          : calendar
              .slice(0, b.days)
              .map((day, i) => portfolio?.get(calendar[i + 1] + "/" + day));
      for (const [symbol, stock] of returns) {
        result.get(symbol)![key] = target
          ? pearson(stock, target, b.days)
          : null;
      }
      continue;
    }
    const selected =
      field === "watchlist"
        ? new Set(lists.find((list) => String(list.id) === group)?.symbols)
        : undefined;
    const members = rows.filter((s) =>
      field === "watchlist" ? selected?.has(s.symbol) : s[field] === group,
    );
    // Average share classes within each issuer before equal weighting issuers.
    const baskets = calendar.slice(1, b.days + 1).map((_, i) => {
      const companies = new Map<string, { sum: number; count: number }>();
      for (const s of members) {
        const v = returns.get(s.symbol)?.[i];
        if (v == null) continue;
        const id = s.cik || s.symbol;
        const c = companies.get(id) ?? { sum: 0, count: 0 };
        c.sum += v;
        c.count++;
        companies.set(id, c);
      }
      let sum = 0;
      for (const c of companies.values()) sum += c.sum / c.count;
      return { companies, sum };
    });
    for (const s of rows) {
      const stock = returns.get(s.symbol);
      if (!stock) continue;
      const peers = baskets.map(({ companies, sum }) => {
        const own = companies.get(s.cik || s.symbol);
        const count = companies.size - (own ? 1 : 0);
        return count
          ? (sum - (own ? own.sum / own.count : 0)) / count
          : undefined;
      });
      result.get(s.symbol)![key] = pearson(stock, peers, b.days);
    }
  }
  return result;
}
