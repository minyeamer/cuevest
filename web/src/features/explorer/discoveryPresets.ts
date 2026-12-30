import { rule, type Rule } from "./screening.ts";
import { valueRules } from "./valuePreset.ts";

export type DiscoveryPreset = {
  name: string;
  summary: string;
  rules: Rule[];
  // The first rule is the primary sort unless market cap is requested.
  order: "ascending" | "descending" | "cap";
};

export const discoveryPresets: Record<string, DiscoveryPreset[]> = {
  "추세와 수급": [
    {
      name: "신고가 접근",
      summary: "52주 고점 5% 이내 · 60일 상승률 10% 이상 · 20일선이 60일선 위",
      order: "descending",
      rules: [
        rule("high52", "-5", "gte"),
        { ...rule("change", "10", "gte"), n: 60 },
        { ...rule("spread", "0", "gt"), n: 20, slow: 60 },
      ],
    },
    {
      name: "거래량 동반 강세",
      summary: "직전 20일 평균 거래량 초과 · 당일 1% 이상 상승 · 양봉",
      order: "descending",
      rules: [
        rule("relative", "1", "gt"),
        { ...rule("change", "1", "gte"), n: 1 },
        rule("intraday", "0", "gt"),
      ],
    },
    {
      name: "변동성 수축",
      summary: "20일 볼린저 밴드 폭 8% 이하 · 60일선 위 · 14일 RSI 45~60",
      order: "ascending",
      rules: [
        rule("width", "8", "lte"),
        { ...rule("ma", "0", "gt"), n: 60 },
        rule("rsi", "45", "between", "60"),
      ],
    },
  ],
  "조정과 반등": [
    {
      name: "상승 추세 눌림목",
      summary: "60일 상승률 8% 이상 · 20일선 대비 −3~+1% · 최근 5일 하락",
      order: "descending",
      rules: [
        { ...rule("change", "8", "gte"), n: 60 },
        rule("ma", "-3", "between", "1"),
        { ...rule("change", "0", "lt"), n: 5 },
      ],
    },
    {
      name: "낙폭 과대 반등",
      summary: "20일 하락률 8% 이상 · 14일 RSI 45 이하 · 당일 종가 반등",
      order: "ascending",
      rules: [
        { ...rule("change", "-8", "lte"), n: 20 },
        rule("rsi", "45", "lte"),
        { ...rule("change", "0", "gt"), n: 1 },
      ],
    },
    {
      name: "가치투자",
      summary:
        "반도체 60일 상관 ±0.1 이내 · 직전 252일 고점 대비 10% 이상 하락 · 최근 5일 내 5일선이 20일선을 상향 돌파하고 우위 유지",
      order: "cap",
      rules: valueRules(),
    },
  ],
  "실적과 주주환원": [
    {
      name: "이익 성장",
      summary:
        "전년 동기 대비 분기 EPS 20%·매출 10% 이상 증가 · 최근 12개월 EPS 15% 이상 성장 및 흑자",
      order: "descending",
      rules: [
        rule("epsGrowthQuarterlyYoy", "20", "gte"),
        rule("revenueGrowthQuarterlyYoy", "10", "gte"),
        rule("epsGrowthTTMYoy", "15", "gte"),
        rule("epsTTM", "0", "gt"),
      ],
    },
    {
      name: "수익성 대비 저평가",
      summary: "PER 1~15배 · ROE 15% 이상 · 영업이익률 10% 이상",
      order: "ascending",
      rules: [
        rule("peTTM", "1", "between", "15"),
        rule("roeTTM", "15", "gte"),
        rule("operatingMarginTTM", "10", "gte"),
      ],
    },
    {
      name: "배당과 저변동성",
      summary:
        "배당수익률 3% 이상 · 배당성향 1~80% · 60일 연환산 변동성 25% 이하",
      order: "descending",
      rules: [
        rule("currentDividendYieldTTM", "3", "gte"),
        rule("payoutRatioTTM", "1", "between", "80"),
        { ...rule("volatility", "25", "lte"), n: 60 },
      ],
    },
  ],
};
