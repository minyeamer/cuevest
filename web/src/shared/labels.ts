const korean: Record<string, string> = {
  "Information Technology": "정보기술",
  "Communication Services": "커뮤니케이션",
  "Consumer Discretionary": "경기소비재",
  "Consumer Staples": "필수소비재",
  Financials: "금융",
  "Health Care": "헬스케어",
  Industrials: "산업재",
  Materials: "소재",
  Energy: "에너지",
  "Real Estate": "부동산",
  Utilities: "유틸리티",
};
export const sectorLabel = (s: string) => korean[s] || s || "미분류";
export const capLabel = (v: number | null) =>
  v == null
    ? "—"
    : "$" +
      (v >= 1e12
        ? (v / 1e12).toFixed(2) + "T"
        : v >= 1e9
          ? (v / 1e9).toFixed(1) + "B"
          : (v / 1e6).toFixed(1) + "M");
export const delta = (v: number | null) =>
  v == null ? "—" : (v > 0 ? "+" : "") + v.toFixed(2) + "%";
