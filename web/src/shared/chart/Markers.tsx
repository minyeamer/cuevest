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
export type Annotations = { trades: Execution[]; dates: Schedule[] };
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

export function Symbols({
  items,
  day,
  x,
  top,
  selected,
  select,
}: {
  items: Annotations;
  day: string;
  x: number;
  top: number;
  selected: boolean;
  select: () => void;
}) {
  const buy = items.trades.some((t) => t.buying);
  const sell = items.trades.some((t) => !t.buying);
  const label = [
    day,
    buy && "매수",
    sell && "매도",
    items.dates.some((d) => !d.peer) && "기업 일정",
    ...items.dates
      .filter((d) => d.peer)
      .map((d) => d.symbol + " 경쟁사 " + d.title),
  ]
    .filter(Boolean)
    .join(" · ");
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
      {buy && <path d="M0 1 L-9 17 H9 Z" fill="var(--up)" />}
      {sell && <path d="M0 37 L-9 21 H9 Z" fill="var(--down)" />}
      {items.dates.some((d) => !d.peer) && (
        <rect x="-7" y="43" width="14" height="14" rx="3" fill="var(--trend)" />
      )}
      {items.dates.some((d) => d.peer) && (
        <path d="M0 60 L8 68 L0 76 L-8 68 Z" fill="var(--down)" />
      )}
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
