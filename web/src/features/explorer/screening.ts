import type { Column } from "./indicators";
import type { Stock } from "../../shared/market";
export type History = {
  symbol: string;
  day: string;
  metrics: Record<string, number> | null;
  dates: string[];
  correlations?: Record<string, number | null>;
  closes: number[];
  volumes: number[];
  highs: number[];
  lows: number[];
  opening: number;
  high52: number | null;
  low52: number | null;
};
export const sections = {
  "가격 · 거래량": {
    price: "종가 ($)",
    cap: "시가총액 (억 달러)",
    change: "N일 등락률 (%)",
    gap: "시가 갭 (%)",
    intraday: "시가 대비 종가 (%)",
    range: "일중 진폭 / 전일 종가 (%)",
    high52: "52주 신고가 대비 (%)",
    low52: "52주 신저가 대비 (%)",
    breakHigh: "직전 N일 최고가 대비 (%)",
    breakLow: "직전 N일 최저가 대비 (%)",
    volume: "거래량 (주)",
    average: "평균 거래량 (주)",
    relative: "평균 대비 거래량 (배)",
    value: "종가 × 거래량 (백만 달러)",
    streak: "연속 상승일 (+) / 하락일 (−)",
  },
  "추세 · 모멘텀": {
    smaPrice: "이동평균 가격 ($)",
    emaPrice: "지수이동평균 가격 ($)",
    ma: "이동평균선 이격률 (%)",
    ema: "지수이동평균선 이격률 (%)",
    gold: "골든크로스",
    death: "데드크로스",
    spread: "단기선 / 장기선 이격률 (%)",
    rsi: "RSI (Wilder)",
    volatility: "연환산 변동성 (%)",
    atr: "평균 진폭 ATR / 종가 (%)",
    boll: "볼린저 밴드 %B (2σ)",
    width: "볼린저 밴드 폭 (%)",
    stoch: "스토캐스틱 빠른 %K",
    williams: "윌리엄스 %R",
    macd: "MACD (12, 26)",
    hist: "MACD 히스토그램 (12, 26, 9)",
    beta: "베타",
  },
  "기업 가치": {
    peTTM: "PER 주가수익비율",
    forwardPE: "예상 PER",
    pb: "PBR 주가순자산비율",
    psTTM: "PSR 주가매출비율",
    pegTTM: "PEG",
    forwardPEG: "예상 PEG",
    pcfShareTTM: "PCR 주가현금흐름비율",
    pfcfShareTTM: "P/FCF 잉여현금흐름 배수",
    ptbvQuarterly: "유형 순자산 배수",
    evEbitdaTTM: "EV / EBITDA",
    evRevenueTTM: "EV / 매출",
    "currentEv/freeCashFlowTTM": "EV / 잉여현금흐름",
    epsTTM: "주당순이익 EPS",
    bookValuePerShareQuarterly: "주당순자산 BPS",
    cashFlowPerShareTTM: "주당 현금흐름",
    revenuePerShareTTM: "주당 매출",
  },
  성장률: {
    epsGrowthQuarterlyYoy: "분기 EPS 증가율 YoY (%)",
    epsGrowthTTMYoy: "EPS 증가율 YoY (%)",
    epsGrowth3Y: "EPS 성장률 3년 (%)",
    epsGrowth5Y: "EPS 성장률 5년 (%)",
    revenueGrowthQuarterlyYoy: "분기 매출 증가율 YoY (%)",
    revenueGrowthTTMYoy: "매출 증가율 YoY (%)",
    revenueGrowth3Y: "매출 성장률 3년 (%)",
    revenueGrowth5Y: "매출 성장률 5년 (%)",
    ebitdaCagr5Y: "EBITDA 연평균 성장률 5년 (%)",
    focfCagr5Y: "잉여현금흐름 연평균 성장률 5년 (%)",
    capexCagr5Y: "설비투자 연평균 성장률 5년 (%)",
    bookValueShareGrowth5Y: "주당순자산 성장률 5년 (%)",
  },
  "수익성 · 재무 건전성 · 배당": {
    roeTTM: "ROE 자기자본이익률 (%)",
    roaTTM: "ROA 총자산이익률 (%)",
    roiTTM: "ROI 투자수익률 (%)",
    grossMarginTTM: "매출총이익률 (%)",
    operatingMarginTTM: "영업이익률 (%)",
    pretaxMarginTTM: "세전이익률 (%)",
    netProfitMarginTTM: "순이익률 (%)",
    assetTurnoverTTM: "자산회전율",
    inventoryTurnoverTTM: "재고자산회전율",
    receivablesTurnoverTTM: "매출채권회전율",
    currentRatioQuarterly: "유동비율 (배)",
    quickRatioQuarterly: "당좌비율 (배)",
    "totalDebt/totalEquityQuarterly": "총부채 / 자본 (배)",
    "longTermDebt/equityQuarterly": "장기부채 / 자본 (배)",
    netInterestCoverageTTM: "이자보상배율",
    currentDividendYieldTTM: "배당수익률 (%)",
    dividendPerShareTTM: "주당 배당금",
    dividendGrowthRate5Y: "배당 성장률 5년 (%)",
    payoutRatioTTM: "배당성향 (%)",
  },
  "기간별 성과": {
    monthToDatePriceReturnDaily: "월초 대비 (%)",
    yearToDatePriceReturnDaily: "연초 대비 (%)",
    "priceRelativeToS&P5004Week": "S&P 500 대비 4주 (%)",
    "priceRelativeToS&P50013Week": "S&P 500 대비 13주 (%)",
    "priceRelativeToS&P50026Week": "S&P 500 대비 26주 (%)",
    "priceRelativeToS&P50052Week": "S&P 500 대비 52주 (%)",
  },
};
export const labels: Record<string, string> = Object.assign(
  {},
  ...Object.values(sections),
);
export const operators = {
  all: "전체",
  gte: "이상",
  lte: "이하",
  gt: "초과",
  lt: "미만",
  between: "범위 내",
  outside: "범위 밖",
  available: "데이터 있음",
};
export type Rule = {
  formula?: Column;
  key: string;
  n: number;
  slow: number;
  days: number;
  op: keyof typeof operators;
  a: string;
  b: string;
};
export function rule(
  key: string,
  a = "",
  op: Rule["op"] = "all",
  b = "",
): Rule {
  return {
    key,
    n: ["rsi", "atr", "williams", "stoch"].includes(key)
      ? 14
      : key === "change"
        ? 5
        : dual(key)
          ? 50
          : 20,
    slow: 200,
    days: 5,
    op,
    a,
    b,
  };
}
export const cross = (k: string) => k === "gold" || k === "death";
export const dual = (k: string) => cross(k) || k === "spread";
export const period = (k: string) =>
  dual(k) ||
  [
    "smaPrice",
    "emaPrice",
    "ma",
    "ema",
    "rsi",
    "atr",
    "stoch",
    "williams",
    "width",
    "boll",
    "volatility",
    "average",
    "relative",
    "change",
    "breakHigh",
    "breakLow",
  ].includes(k);
export const bounds = (r: Rule) => r.op === "between" || r.op === "outside";
const validDays = (v: number) => Number.isInteger(v) && v >= 1 && v <= 252;
export function valid(r: Rule) {
  if (
    (r.key === "formula"
      ? !r.formula?.source?.trim()
      : !Object.hasOwn(labels, r.key)) ||
    !Object.hasOwn(operators, r.op)
  )
    return false;
  if (period(r.key) && !validDays(r.n)) return false;
  if (dual(r.key) && (!validDays(r.slow) || r.slow <= r.n)) return false;
  if (cross(r.key)) return validDays(r.days);
  const numeric = (s: string) =>
    typeof s === "string" && s.trim() !== "" && Number.isFinite(+s);
  return (
    r.op === "all" ||
    r.op === "available" ||
    (numeric(r.a) && (!bounds(r) || (numeric(r.b) && +r.b >= +r.a)))
  );
}
export function matches(r: Rule, v: number | null) {
  if (r.op === "all" && !cross(r.key)) return true;
  if (v == null || !Number.isFinite(v)) return false;
  if (cross(r.key)) return v < r.days;
  switch (r.op) {
    case "gte":
      return v >= +r.a;
    case "gt":
      return v > +r.a;
    case "lt":
      return v < +r.a;
    case "lte":
      return v <= +r.a;
    case "between":
      return v >= +r.a && v <= +r.b;
    case "outside":
      return v < +r.a || v > +r.b;
    case "all":
    case "available":
      return true;
  }
}
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const avg = (xs: number[]) => sum(xs) / xs.length;
const distance = (p: number, base: number) =>
  base > 0 ? ((p - base) * 100) / base : NaN;
// Arrays are newest first. Seed exponential averages with the oldest full window.
function exponential(xs: number[], n: number) {
  const out = [avg(xs.slice(-n))];
  for (let i = xs.length - n - 1; i >= 0; i--)
    out.push(out.at(-1)! + ((xs[i] - out.at(-1)!) * 2) / (n + 1));
  return out.reverse();
}
function signal(r: Rule, c: number[]) {
  const { n, slow, days, key } = r;
  if (c.length < slow) return NaN;
  let fastSum = sum(c.slice(0, n)),
    slowSum = sum(c.slice(0, slow));
  if (key === "spread") return distance(fastSum / n, slowSum / slow);
  const diff = () =>
    (fastSum / n - slowSum / slow) * (key === "death" ? -1 : 1);
  let now = diff();
  for (let i = 0; i < days && i + slow < c.length; i++) {
    fastSum += c[i + n] - c[i];
    slowSum += c[i + slow] - c[i];
    const prev = diff();
    if (now > 1e-10 && prev <= 1e-10) return i;
    now = prev;
  }
  return NaN;
}
function compute(r: Rule, s: Stock, d: History) {
  const { key, n } = r,
    { closes: c, volumes: v, lows: l, highs: h } = d,
    p = c[0];
  if (dual(key)) return signal(r, c);
  if (period(key) && c.length < n) return NaN;
  switch (key) {
    case "price":
      return p;
    case "cap":
      return s.cap == null ? NaN : s.cap / 1e8;
    case "volume":
      return v[0];
    case "value":
      return (v[0] * p) / 1e6;
    case "change":
      return distance(p, c[n]);
    case "intraday":
      return distance(p, d.opening);
    case "gap":
      return distance(d.opening, c[1]);
    case "range":
      return ((h[0] - l[0]) * 100) / c[1];
    case "high52":
      return distance(p, d.high52 ?? 0);
    case "low52":
      return distance(p, d.low52 ?? 0);
    case "breakHigh":
      return h.length > n ? distance(p, Math.max(...h.slice(1, n + 1))) : NaN;
    case "breakLow":
      return l.length > n ? distance(p, Math.min(...l.slice(1, n + 1))) : NaN;
    case "relative":
    case "average": {
      if (v.length <= n) return NaN;
      const base = avg(v.slice(1, n + 1));
      return key === "average" ? base : v[0] / base;
    }
    case "streak": {
      if (c.length < 2) return NaN;
      const sign = Math.sign(p - c[1]);
      let count = 0;
      while (
        count + 1 < c.length &&
        sign &&
        Math.sign(c[count] - c[count + 1]) === sign
      )
        count++;
      return count * sign;
    }
    case "smaPrice":
      return avg(c.slice(0, n));
    case "emaPrice":
      return exponential(c, n)[0];
    case "ma":
      return distance(p, avg(c.slice(0, n)));
    case "ema":
      return distance(p, exponential(c, n)[0]);
    case "macd":
    case "hist": {
      if (c.length < (key === "macd" ? 26 : 34)) return NaN;
      const fast = exponential(c, 12),
        line = exponential(c, 26).map((x, i) => fast[i] - x);
      return key === "macd" ? line[0] : line[0] - exponential(line, 9)[0];
    }
    case "rsi": {
      if (c.length <= n) return NaN;
      let gain = 0,
        loss = 0;
      for (let i = c.length - 2; i >= 0; i--) {
        const delta = c[i] - c[i + 1],
          weight = i < c.length - 1 - n ? (n - 1) / n : 1;
        gain = gain * weight + Math.max(delta, 0) / n;
        loss = loss * weight + Math.max(-delta, 0) / n;
      }
      return gain + loss ? (100 * gain) / (gain + loss) : 50;
    }
    case "atr":
      return (
        (100 *
          avg(
            h
              .slice(0, n)
              .map((x, i) => Math.max(x, c[i + 1]) - Math.min(l[i], c[i + 1])),
          )) /
        p
      );
    case "stoch":
    case "williams": {
      const low = Math.min(...l.slice(0, n)),
        high = Math.max(...h.slice(0, n));
      return ((p - low) * 100) / (high - low) - (key === "williams" ? 100 : 0);
    }
    case "volatility":
    case "boll":
    case "width": {
      const xs =
        key === "volatility"
          ? c.slice(0, n).map((x, i) => Math.log(x / c[i + 1]))
          : c.slice(0, n);
      const mean = avg(xs),
        sd = Math.sqrt(avg(xs.map((x) => (x - mean) ** 2)));
      if (key === "volatility") return sd * Math.sqrt(252) * 100;
      return key === "width" ? (400 * sd) / mean : 50 + (25 * (p - mean)) / sd;
    }
    default:
      return d.metrics?.[key];
  }
}
export function measure(r: Rule, s: Stock, d?: History) {
  if (!d || s.day !== d.day || !valid(r)) return null;
  const v = compute(r, s, d);
  return v != null && Number.isFinite(v) ? Number(v.toFixed(10)) : null;
}

export function satisfies(
  rules: Rule[],
  values: (number | null)[],
  any: boolean,
) {
  let active = false;
  for (const [i, r] of rules.entries()) {
    if (r.op === "all" && !cross(r.key)) continue;
    active = true;
    if (matches(r, values[i]) === any) return any;
  }
  return !active || !any;
}
