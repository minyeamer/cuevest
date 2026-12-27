import { fmt } from "../format";

type Execution = {
  id: number;
  note: number | null;
  title: string | null;
  buying: boolean;
  stamp: string;
  price: string;
  qty: string;
  reason: string;
};
type Schedule = {
  peer?: boolean;
  symbol: string;
  source: string;
  title: string;
  day: string;
  slot: string;
  actual: number | null;
  estimate: number | null;
};
export type Annotations = {
  coverage?: { first: string | null; last: string | null; count: number }[];
  trades: Execution[];
  dates: Schedule[];
};
export type Dots = Map<string, Annotations>;

export function groupDates(data: Annotations, symbol: string, peers: boolean) {
  const days: Dots = new Map();
  function at(key: string) {
    if (!days.has(key)) days.set(key, { trades: [], dates: [] });
    return days.get(key)!;
  }
  for (const t of data.trades) at(t.stamp.slice(0, 10)).trades.push(t);
  for (const d of data.dates)
    if (peers || d.symbol === symbol)
      at(d.day).dates.push({ ...d, peer: d.symbol !== symbol });
  return days;
}

const glyphs = [
  ["M0 -9 L-9 7 H9 Z", "up"],
  ["M0 9 L-9 -7 H9 Z", "down"],
  ["M-7 -7 H7 V7 H-7 Z", "trend"],
  ["M0 -9 L9 0 L0 9 L-9 0 Z", "down"],
  [
    "M0 -10 L3 -3 L10 -3 L5 2 L6 9 L0 5 L-6 9 L-5 2 L-10 -3 L-3 -3 Z",
    "news-gold",
  ],
  ["M-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0", "link"],
];
export function Symbols({
  width,
  items,
  day,
  x,
  top,
  selected,
  select,
  priority,
  headline,
}: {
  width: number;
  items?: Annotations;
  day: string;
  x: number;
  top: number;
  selected: boolean;
  select: () => void;
  priority: number;
  headline?: string;
}) {
  const label = [
    day,
    items?.trades.some((t) => t.buying) && "매수",
    items?.trades.some((t) => !t.buying) && "매도",
    ...(items?.dates ?? []).map(
      (d) => d.symbol + (d.peer ? " 경쟁사 " : " 기업 일정 ") + d.title,
    ),
    headline && "주요 뉴스 · " + headline,
    priority === 5 && "기타 이벤트",
  ]
    .filter(Boolean)
    .join(" · ");
  const [path, color] = glyphs[priority];
  return (
    <g
      role="button"
      aria-label={label}
      tabIndex={0}
      transform={`translate(${x} ${top})`}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          select();
        }
      }}
      onClick={(e) => {
        e.stopPropagation();
        select();
      }}
      className="tradeMarker"
      stroke={selected ? "var(--text)" : "var(--inset)"}
      strokeWidth={1.3}
    >
      <title>{label}</title>
      <rect
        x={-width / 2}
        y="-10"
        width={width}
        height="20"
        fill="transparent"
        stroke="none"
      />
      <path pointerEvents="none" d={path} fill={`var(--${color})`} />
    </g>
  );
}
export function DayCard({
  day,
  items,
  note,
}: {
  day: string;
  items: Annotations;
  note: (id: number) => void;
}) {
  return (
    <div className="dayCard">
      <b>{day} · 미국 동부 시간</b>
      {items.trades.map((t, i) => (
        <div key={i} className="dayItem">
          <div className="row">
            <b className={t.buying ? "up" : "down"}>
              {t.buying ? "▲ 매수" : "▼ 매도"} {t.stamp.slice(11)}
            </b>
            <span>
              {t.qty}주 × ${t.price}
            </span>
          </div>
          <div>{t.reason || "매매 근거 미기록"}</div>
          {t.note !== null ? (
            <button onClick={() => note(t.note!)}>
              분석 노트 · {t.title} ↗
            </button>
          ) : (
            <small>연결된 분석 노트 없음</small>
          )}
        </div>
      ))}
      {items.dates.map((e, i) => (
        <div key={"e" + i} className="dayItem">
          <b>
            {e.peer ? (
              <span className="down">◆ 경쟁사</span>
            ) : (
              <span className="scheduleSquare">■</span>
            )}{" "}
            {e.symbol} · {e.title}
          </b>
          <small>
            {e.slot} · {e.source}
            {e.source === "Finnhub Calendar" &&
              " · EPS 예상 " + fmt(e.estimate) + " / 실제 " + fmt(e.actual)}
          </small>
        </div>
      ))}
    </div>
  );
}
