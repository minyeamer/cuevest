import type { Bar } from "../market";
import { Symbols, type Dots } from "./Markers";
export function Chart({
  dots,
  bars,
  mode,
  large = false,
  cursor,
  markers,
  news,
  selectDay,
}: {
  bars: Bar[];
  mode: string;
  large?: boolean;
  cursor?: number;
  news?: ReadonlyMap<string, string>;
  markers?: { has(day: string): boolean };
  dots?: Dots;
  selectDay?: (i: number) => void;
}) {
  if (!bars.length) return <span className="muted">시세 대기</span>;
  const w = large ? 700 : 165,
    h = large ? 186 : 40,
    d = w / bars.length,
    min = Math.min(...bars.map((b) => Math.min(b.l, b.ma))),
    max = Math.max(...bars.map((b) => Math.max(b.h, b.ma))),
    y = (p: number) => h - 3 - ((h - 6) * (p - min)) / (max - min || 1),
    x = (i: number) => d * (i + 0.5);
  // Stagger neighboring headlines while keeping their trading-day x coordinates.
  const laneEnds: number[] = [];
  const lanes =
    news &&
    bars.map((bar, i) => {
      if (!news.has(bar.day)) return 0;
      const free = laneEnds.findIndex((end) => end <= x(i));
      const lane =
        free >= 0
          ? free
          : laneEnds.length < 4
            ? laneEnds.length
            : laneEnds.indexOf(Math.min(...laneEnds));
      laneEnds[lane] = x(i) + 22;
      return lane;
    });
  const trendPoints = bars.map((b, i) => x(i) + "," + y(b.ma)).join(" ");
  const color = bars.at(-1)!.c >= bars[0].c ? "var(--up)" : "var(--down)";
  return (
    <svg
      viewBox={`0 0 ${w} ${large ? h + 108 + Math.max(0, laneEnds.length - 1) * 22 : h}`}
      onClick={
        selectDay &&
        ((e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          selectDay(
            Math.max(
              0,
              Math.min(
                bars.length - 1,
                Math.floor(
                  ((e.clientX - rect.left) * bars.length) / rect.width,
                ),
              ),
            ),
          );
        })
      }
      width={large ? "100%" : 165}
      aria-label="일봉 추이"
    >
      {mode === "캔들" ? (
        bars.map((b, i) => (
          <g key={b.day} stroke={b.c >= b.o ? "var(--up)" : "var(--down)"}>
            <title>
              {b.day} O {b.o} H {b.h} L {b.l} C {b.c} V {b.v}
            </title>
            <path d={`M${x(i)} ${y(b.h)}V${y(b.l)}`} />
            <path
              strokeWidth={Math.min(large ? 24 : 7, Math.max(1, d * 0.7))}
              d={`M${x(i)} ${y(b.o)}V${y(b.c) + 0.35}`}
            />
          </g>
        ))
      ) : bars.length === 1 ? (
        <circle cx={x(0)} cy={y(bars[0].c)} r="2.5" fill={color} />
      ) : (
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="1.7"
          points={bars.map((b, i) => x(i) + "," + y(b.c)).join(" ")}
        />
      )}
      {(mode === "추세선" || large) && (
        <g fill="none" pointerEvents="none">
          <polyline
            stroke="var(--inset)"
            strokeWidth="4"
            points={trendPoints}
          />
          <polyline
            stroke="var(--trend)"
            strokeWidth="2"
            points={trendPoints}
          />
        </g>
      )}
      {markers &&
        bars.map(
          (b, i) =>
            markers.has(b.day) &&
            !news?.has(b.day) && (
              <circle
                key={b.day}
                cx={x(i)}
                cy={h + 91}
                r={cursor === i ? 10 : 6}
                fill="var(--link)"
              />
            ),
        )}
      {news &&
        selectDay &&
        bars.map((bar, i) => {
          const title = news.get(bar.day);
          if (!title) return null;
          const label = bar.day + " 주요 뉴스 · " + title;
          return (
            <g
              key={bar.day}
              className="tradeMarker"
              role="button"
              tabIndex={0}
              aria-label={label}
              transform={`translate(${x(i)} ${h + 91 + (lanes?.[i] ?? 0) * 22})`}
              onClick={(e) => {
                e.stopPropagation();
                selectDay(i);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  selectDay(i);
                }
              }}
            >
              <title>{label}</title>
              <rect
                x="-10"
                y="-10"
                width="20"
                height="20"
                fill="transparent"
                stroke="none"
              />
              <path
                d="M0 -10 L3 -3 L10 -3 L5 2 L6 9 L0 5 L-6 9 L-5 2 L-10 -3 L-3 -3 Z"
                fill="var(--news-gold)"
                stroke={cursor === i ? "var(--text)" : "var(--inset)"}
              />
            </g>
          );
        })}
      {dots &&
        selectDay &&
        bars.map((bar, i) => {
          const items = dots.get(bar.day);
          return (
            items && (
              <Symbols
                key={bar.day}
                day={bar.day}
                items={items}
                top={h + 2}
                x={x(i)}
                selected={i === cursor}
                select={() => selectDay(i)}
              />
            )
          );
        })}
      {cursor != null && (
        <path
          stroke="var(--text)"
          strokeDasharray="4 3"
          pointerEvents="none"
          d={`M${x(cursor)} 0V${h}`}
        />
      )}
    </svg>
  );
}
