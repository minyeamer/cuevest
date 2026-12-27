import { useEffect, useRef, useState, useMemo } from "react";
import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";
import type { Stock } from "../../shared/market";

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
const colors = [
  "#b42944",
  "#a1384f",
  "#803d52",
  "#604253",
  "#394556",
  "#305453",
  "#226958",
  "#127855",
  "#00804d",
];
const heat = (v: number | null) =>
  v == null
    ? "#252e3a"
    : colors[
        4 +
          Math.sign(v) *
            (Math.abs(v) < 0.1
              ? 0
              : Math.abs(v) < 1
                ? 1
                : Math.abs(v) < 2
                  ? 2
                  : Math.abs(v) < 3
                    ? 3
                    : 4)
      ];
type Group = { name: string; stock?: Stock; children?: Group[] };
function group(rows: Stock[], key: "sector" | "industry"): Group[] {
  const buckets = new Map<string, Stock[]>();
  for (const s of rows) {
    const name = s[key] || "미분류";
    if (!buckets.has(name)) buckets.set(name, []);
    buckets.get(name)!.push(s);
  }
  return Array.from(buckets, ([name, items]) => ({
    name,
    children:
      key === "sector"
        ? group(items, "industry")
        : items.map((stock) => ({ name: stock.symbol, stock })),
  }));
}
type Props = {
  rows: Stock[];
  open: (s: string) => void;
  focus: (s: string) => void;
  sector: string;
};
export function MarketMap({ rows, open, focus, sector }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, resize] = useState(0),
    [hover, show] = useState<Stock | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      resize(Math.floor(entry.contentRect.width)),
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const priced = rows.filter((s) => s.cap && s.cap > 0);
  const height =
    width < 700
      ? sector
        ? 530
        : 930
      : Math.max(640, Math.round(width * 0.61));
  const nodes = useMemo(() => {
    const root = hierarchy<Group>({
      name: "all",
      children: group(priced, "sector"),
    })
      .sum((d) => d.stock?.cap || 0)
      .sort((a, b) => b.value! - a.value!);
    return treemap<Group>()
      .size([width, height])
      .tile(treemapSquarify.ratio(1.1))
      .paddingInner((n) => (n.depth === 0 ? 5 : n.depth === 1 ? 2 : 1))
      .paddingTop((n) => {
        const r = n as typeof n & {
          x0: number;
          x1: number;
          y0: number;
          y1: number;
        };
        return n.depth === 1
          ? Math.min(23, (r.y1 - r.y0) * 0.38)
          : n.depth === 2 && r.x1 - r.x0 > 115 && r.y1 - r.y0 > 90
            ? 16
            : 0;
      })(root)
      .descendants()
      .slice(1);
  }, [width, height, rows]);
  const missing = rows.filter((s) => !s.cap);
  return (
    <div className="map">
      <div className="mapLegend">
        <span>면적 · 시가총액　 색상 · 일간 등락률</span>
        <svg width="224" height="23" aria-label="하락은 빨강, 상승은 초록">
          {[-3, -2, -1, 0, 1, 2, 3].map((v, i) => (
            <g key={i}>
              <rect x={32 * i} y={0} width={32} height={23} fill={heat(v)} />
              <text
                x={32 * i + 16}
                y={16}
                fontSize={11}
                textAnchor="middle"
                fill="white"
              >
                {(v > 0 ? "+" : "") + v + "%"}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <div className="mapInfo">
        {hover ? (
          <>
            <b>{hover.symbol}</b> {hover.name} · {hover.industry} ·{" "}
            {capLabel(hover.cap)} · {delta(hover.change)}
          </>
        ) : (
          <>
            시총 확인 {priced.length}개 기업 · 섹터 제목을 누르면 확대하고
            종목을 누르면 상세 정보를 엽니다.
          </>
        )}
      </div>
      <div ref={ref}>
        {width > 0 && priced.length > 0 && (
          <svg
            className="treemap"
            width="100%"
            height={height}
            aria-label="섹터·세부 업종별 시가총액 지도"
            onMouseLeave={() => show(null)}
          >
            {nodes.map((n) => {
              const { x0, y0, x1, y1 } = n,
                w = x1 - x0,
                h = y1 - y0,
                s = n.data.stock;
              if (w <= 0 || h <= 0) return null;
              const key = n
                .ancestors()
                .map((a) => a.data.name)
                .join("/");
              if (!s) {
                const top = n.depth === 1;
                if (!top && (w <= 115 || h <= 90)) return null;
                const label = top ? sectorLabel(n.data.name) : n.data.name;
                const bar = top ? Math.min(23, h * 0.38) : 16;
                const fit = top
                  ? Math.min(13, (w - 10) / label.length, bar * 0.66)
                  : 10;
                const limit = Math.floor((w - 10) / 6);
                const toggle = () => {
                  show(null);
                  focus(sector ? "" : n.data.name);
                };
                return (
                  <g
                    key={key}
                    role={top ? "button" : undefined}
                    tabIndex={top ? 0 : undefined}
                    aria-label={top ? label : undefined}
                    className={top ? "mapHead" : ""}
                    onClick={top ? toggle : undefined}
                    onKeyDown={(e) => {
                      if (top && e.key === "Enter") toggle();
                    }}
                    onMouseEnter={() => show(null)}
                  >
                    <title>
                      {label} · {capLabel(n.value ?? null)}
                    </title>
                    <rect
                      x={x0}
                      y={y0}
                      width={w}
                      height={bar}
                      fill={top ? "#233247" : "#334155"}
                    />
                    {fit >= 8 && (
                      <text
                        x={x0 + 5}
                        y={y0 + bar * 0.5}
                        dominantBaseline="central"
                        fontSize={fit}
                        fontWeight={top ? 700 : 500}
                        fill={top ? "#f3f7ff" : "#d9e5f4"}
                      >
                        {!top && label.length > limit
                          ? label.slice(0, limit - 1) + "…"
                          : label}
                      </text>
                    )}
                  </g>
                );
              }
              const size = Math.min(
                36,
                (w - 4) / (s.symbol.length * 0.79),
                h * 0.48,
              );
              const percent = size >= 12 && w >= 51 && h >= 36;
              const name =
                s.symbol +
                " · " +
                s.name +
                " · " +
                delta(s.change) +
                " · " +
                capLabel(s.cap);
              return (
                <g
                  key={key}
                  className="tile"
                  role="button"
                  tabIndex={size >= 10 ? 0 : -1}
                  aria-label={name}
                  onMouseEnter={() => show(s)}
                  onFocus={() => show(s)}
                  onClick={() => open(s.symbol)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") open(s.symbol);
                  }}
                >
                  <title>{name}</title>
                  <rect
                    x={x0}
                    y={y0}
                    width={w}
                    height={h}
                    fill={heat(s.change)}
                  />
                  {size >= 9 && (
                    <text
                      x={x0 + w / 2}
                      y={y0 + h / 2 - (percent ? size * 0.34 : 0)}
                      dominantBaseline="central"
                      textAnchor="middle"
                      fill="white"
                      fontWeight={700}
                      fontSize={size}
                    >
                      {s.symbol}
                    </text>
                  )}
                  {percent && (
                    <text
                      x={x0 + w / 2}
                      y={y0 + h / 2 + size * 0.52}
                      dominantBaseline="central"
                      textAnchor="middle"
                      fill="white"
                      fontSize={Math.min(w / 5, Math.max(10, size * 0.53))}
                    >
                      {delta(s.change)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
      {missing.length > 0 && (
        <details>
          <summary>시총 미확인 · 맵 제외 {missing.length}개 기업</summary>
          <div className="row">
            {missing.map((s) => (
              <button key={s.symbol} onClick={() => open(s.symbol)}>
                {s.symbol}
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
