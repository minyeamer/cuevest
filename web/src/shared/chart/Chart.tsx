import type { Bar } from "../market";
import { markerPriority } from "./priority";
import { Symbols, type Dots } from "./Markers";
export function Chart({
  dots,
  bars,
  mode,
  large = false,
  cursor,
  anchor,
  markers,
  news,
  selectDay,
}: {
  bars: Bar[];
  mode: string;
  large?: boolean;
  cursor?: number;
  anchor?: string;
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
  const marks =
    large && selectDay
      ? bars
          .map((bar, i) => {
            const items = dots?.get(bar.day);
            const headline = news?.get(bar.day);
            const priority = markerPriority(
              items,
              !!headline,
              !!markers?.has(bar.day),
            );
            return { i, day: bar.day, items, headline, priority };
          })
          .filter((m) => m.priority >= 0)
          .sort(
            (a, b) =>
              b.priority - a.priority ||
              Number(a.i === cursor) - Number(b.i === cursor),
          )
      : [];
  const focus = anchor ? bars.findIndex((b) => b.day === anchor) : -1;
  const trendPoints = bars.map((b, i) => x(i) + "," + y(b.ma)).join(" ");
  const color = bars.at(-1)!.c >= bars[0].c ? "var(--up)" : "var(--down)";
  return (
    <svg
      viewBox={`0 0 ${w} ${large ? h + 32 : h}`}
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
      {selectDay &&
        marks.map((m) => (
          <Symbols
            key={m.day}
            day={m.day}
            items={m.items}
            headline={m.headline}
            width={Math.min(19, d)}
            priority={m.priority}
            x={x(m.i)}
            top={h + 17}
            selected={m.i === cursor}
            select={() => selectDay(m.i)}
          />
        ))}
      {focus >= 0 && (
        <g pointerEvents="none" fill="var(--news-gold)">
          <rect
            x={x(focus) - Math.max(4, d / 2)}
            y="0"
            width={Math.max(8, d)}
            height={h}
            opacity=".18"
          />
          <path
            d={`M${x(focus)} 0v${h}`}
            stroke="var(--news-gold)"
            strokeWidth="2"
            strokeDasharray="4 3"
          />
          <path d={`M${x(focus) - 6} -4h12l-6 8Z`} />
        </g>
      )}
      {cursor != null && cursor !== focus && (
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
