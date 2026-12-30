import {
  correlationPattern,
  parseBenchmark,
  expression as benchmarkKey,
  type Benchmark,
} from "./correlation.ts";
import type { Stock } from "../../shared/market";
import {
  labels,
  rule,
  period,
  dual,
  cross,
  measure,
  valid,
  type History,
} from "./screening.ts";

// Keep expression identifiers independent of localized labels.
const names: Record<string, string> = {
  smaPrice: "MA",
  emaPrice: "EMA",
  ma: "MA_GAP",
  ema: "EMA_GAP",
  price: "CLOSE",
  peTTM: "PER",
  pb: "PBR",
  psTTM: "PSR",
  roeTTM: "ROE",
  roaTTM: "ROA",
  epsTTM: "EPS",
  currentDividendYieldTTM: "YIELD",
  relative: "RVOL",
  average: "AVG_VOLUME",
  hist: "MACD_HIST",
  atr: "ATR_PCT",
  cap: "CAP_100M",
  value: "VALUE_1M",
};
export const catalog = Object.entries(labels).map(([key, label]) => {
  const name = names[key] ?? key.replace(/[^a-zA-Z0-9]+/g, "_").toUpperCase();
  const r = rule(key);
  const args = cross(key)
    ? [r.n, r.slow, r.days]
    : dual(key)
      ? [r.n, r.slow]
      : period(key)
        ? [r.n]
        : [];
  return {
    name,
    key,
    label,
    args,
    example: name + (args.length ? "(" + args.join(", ") + ")" : ""),
  };
});
const functions = new Map(catalog.map((x) => [x.name, x]));
type Calc = (s: Stock, d: History | undefined) => number;
export type Formula = ((s: Stock, d?: History) => number | null) & {
  benchmarks: Benchmark[];
};

// Parse once per column. Only arithmetic and catalog lookups can run.
export function compile(source: string): Formula {
  if (source.length > 240) throw Error("수식은 240자까지 입력할 수 있습니다.");
  const benchmarks: Benchmark[] = [];
  let pos = 0;
  function skip() {
    while (/\s/.test(source.charAt(pos))) pos++;
  }
  function take(c: string) {
    skip();
    if (source[pos] !== c) return false;
    pos++;
    return true;
  }
  function error(msg: string): never {
    throw Error(pos + 1 + "번째 문자 · " + msg);
  }
  function atom(): Calc {
    if (take("-")) {
      const x = atom();
      return (s, d) => -x(s, d);
    }
    if (take("+")) return atom();
    if (take("(")) {
      const x = expression();
      if (!take(")")) error("닫는 괄호가 필요합니다.");
      return x;
    }
    const literal = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(source.slice(pos))?.[0];
    if (literal) {
      pos += literal.length;
      return () => Number(literal);
    }
    const match = correlationPattern.exec(source.slice(pos));
    if (match) {
      const b = parseBenchmark(match[0])!;
      if (b.days < 2 || b.days > 252 || !b.group.trim())
        error("비교 대상과 기간(2~252거래일)을 확인하세요.");
      if (b.field === "watchlist" && !/^[1-9]\d*$/.test(b.group))
        error("비교할 관심 그룹을 선택하세요.");
      benchmarks.push(b);
      pos += match[0].length;
      const key = benchmarkKey(b);
      return (_, d) => d?.correlations?.[key] ?? NaN;
    }
    const id = /^[a-zA-Z_][a-zA-Z_0-9]*/.exec(source.slice(pos))?.[0];
    if (!id) return error("숫자나 지표를 입력하세요.");
    const item = functions.get(id.toUpperCase());
    if (!item) return error("알 수 없는 지표 " + id);
    pos += id.length;
    const args: number[] = [];
    if (take("(")) {
      if (!take(")")) {
        do {
          skip();
          const n = /^\d+/.exec(source.slice(pos))?.[0];
          if (!n) return error("기간은 1~252 사이 정수로 입력하세요.");
          args.push(Number(n));
          pos += n.length;
        } while (take(","));
        if (!take(")")) error("기간과 닫는 괄호를 확인하세요.");
      }
    }
    if (args.length !== item.args.length) error("입력 예시 " + item.example);
    const r = rule(item.key);
    if (args.length) r.n = args[0];
    if (args.length > 1) r.slow = args[1];
    if (args.length > 2) r.days = args[2];
    if (!valid(r)) error("기간은 1~252일이며 단기는 장기보다 짧아야 합니다.");
    return (s, d) => measure(r, s, d) ?? NaN;
  }
  function product(): Calc {
    let result = atom();
    while (true) {
      const mul = take("*");
      if (!mul && !take("/")) return result;
      const left = result,
        right = atom();
      result = (s, d) => {
        const a = left(s, d),
          b = right(s, d);
        const v = mul ? a * b : a / b;
        return Number.isFinite(v) ? v : NaN;
      };
    }
  }
  function expression(): Calc {
    let result = product();
    while (true) {
      const plus = take("+");
      if (!plus && !take("-")) return result;
      const left = result,
        right = product();
      result = (s, d) => left(s, d) + (plus ? 1 : -1) * right(s, d);
    }
  }
  const run = expression();
  skip();
  if (pos !== source.length) error("연산자나 괄호를 확인하세요.");
  return Object.assign(
    (s: Stock, d?: History) => {
      const v = run(s, d);
      return Number.isFinite(v) ? v : null;
    },
    { benchmarks },
  );
}
