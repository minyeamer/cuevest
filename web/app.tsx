import { ThemePicker } from "./ThemePicker";
import { Status } from "./Status";
import { Analysis } from "./Analysis";
import { Events, type Entry } from "./Events";
import { Finance } from "./Finance";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import { MarketMap, sectorLabel, capLabel } from "./MarketMap";
import "./responsive.css";
import "./workspace.css";
import { Calendar } from "./Calendar";
import { Notebook } from "./Notebook";
export type Stock = {
  cap: number | null;
  cap_source: string | null;
  cap_date: string | null;
  symbol: string;
  name: string;
  cik: string;
  sector: string;
  industry: string;
  indices: string;
  c: number | null;
  change: number | null;
  v: number | null;
  src: string;
  day: string;
};
type Bar = {
  symbol: string;
  o: number;
  c: number;
  h: number;
  l: number;
  ma: number;
  day: string;
  v: number;
};
export async function api(path: string, data?: unknown) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  if (!r.ok) throw Error("요청 실패");
  return r.json();
}
export const fmt = (n: number | null | undefined) =>
  n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const indexes: Record<string, string> = {
  SP500: "S&P 500",
  NDX: "Nasdaq-100",
  DJIA: "Dow 30",
};
import {
  Symbols,
  DayCard,
  groupDates,
  type Annotations,
  type Dots,
} from "./Markers";
function Chart({
  dots,
  bars,
  mode,
  large = false,
  cursor,
  markers,
  selectDay,
}: {
  bars: Bar[];
  mode: string;
  large?: boolean;
  cursor?: number;
  markers?: Map<string, Entry[]>;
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
  const trendPoints = bars.map((b, i) => x(i) + "," + y(b.ma)).join(" ");
  const color = bars.at(-1)!.c >= bars[0].c ? "var(--up)" : "var(--down)";
  return (
    <svg
      viewBox={`0 0 ${w} ${large ? h + 86 : h}`}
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
            markers.has(b.day) && (
              <circle
                key={b.day}
                cx={x(i)}
                cy={h + 72}
                r={cursor === i ? 10 : 6}
                fill="var(--link)"
              />
            ),
        )}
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

const eastern = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/New_York",
});
type ChartLinks = { version: string; openNote: (id: number) => void };
function History({
  version,
  openNote,
  symbol,
  bars,
  items,
}: {
  symbol: string;
  bars: Bar[];
  items: Entry[];
} & ChartLinks) {
  const [day, choose] = useState(""),
    [id, inspect] = useState(0);
  const [data, setData] = useState<Annotations>({ trades: [], dates: [] }),
    [peers, include] = useState(false),
    [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    api("markers/" + symbol)
      .then((v) => {
        if (live) {
          setData(v);
          fail(false);
        }
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [symbol, version]);
  const dots = groupDates(data, symbol, peers);
  const keys = [...dots.keys()].sort();
  const observed = new Set(bars.map((b) => b.day));
  const last = bars.at(-1)?.day ?? "";
  const outside = keys.filter(
    (k) =>
      !observed.has(k) &&
      (k > last || dots.get(k)!.trades.length || k >= bars[0]?.day),
  );
  const select = (date: string) => {
    choose(date);
    inspect(0);
  };
  const selected = day || last;
  const details = dots.get(selected);
  const extra = (
    <>
      {failed && <p role="alert">거래와 일정을 불러오지 못했습니다.</p>}
      <div className="row markerTools">
        <select
          aria-label="매매일 선택"
          value={dots.get(selected)?.trades.length ? selected : ""}
          onChange={(e) => select(e.target.value)}
        >
          <option disabled value="">
            매매일 선택
          </option>
          {keys
            .filter((k) => dots.get(k)!.trades.length)
            .reverse()
            .map((k) => (
              <option key={k} value={k}>
                {k} · {dots.get(k)!.trades.length}건
              </option>
            ))}
        </select>
        <label className="agendaToggle">
          <input
            type="checkbox"
            checked={peers}
            onChange={(e) => include(e.target.checked)}
          />
          경쟁사 일정 포함
        </label>
      </div>
      {outside.length > 0 && (
        <div className="extraDates">
          <small>일봉 범위 밖 · 예정 일정 및 거래</small>
          <div>
            {outside.map((k) => {
              const v = dots.get(k)!;
              return (
                <button
                  key={k}
                  aria-pressed={k === selected}
                  onClick={() => select(k)}
                >
                  {k} ·{" "}
                  {v.trades.length
                    ? "매매"
                    : v.dates[0].symbol + " " + v.dates[0].title}
                  {v.trades.length + v.dates.length > 1
                    ? " 외 " + (v.trades.length + v.dates.length - 1) + "건"
                    : ""}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {details && <DayCard day={selected} items={details} note={openNote} />}
    </>
  );
  if (!bars.length)
    return (
      <>
        <p>일봉 대기 중</p>
        {extra}
      </>
    );

  const markers = new Map<string, Entry[]>();
  for (const item of items) {
    if (!item.stamp) continue;
    const date = eastern.format(new Date(item.stamp));
    if (!markers.has(date)) markers.set(date, []);
    markers.get(date)!.push(item);
  }
  const pos = bars.findIndex((b) => b.day === day);
  const cursor = pos < 0 ? bars.length - 1 : pos;
  const bar = bars[cursor],
    matches = markers.get(selected) ?? [];
  const active = matches.find((m) => m.id === id);
  const jump = (i: number) => {
    choose(bars[i].day);
    inspect(0);
  };
  const dates = bars.filter(
    (b) => markers.has(b.day) || dots.get(b.day)?.dates.length,
  );
  return (
    <>
      <div className="plot">
        <div className="ohlc">
          <b>
            {bar.day}
            {selected !== bar.day ? " · 최근 종가" : ""}
          </b>
          <span>시 {fmt(bar.o)}</span>
          <span>고 {fmt(bar.h)}</span>
          <span>저 {fmt(bar.l)}</span>
          <span>종 {fmt(bar.c)}</span>
          <span>거래량 {fmt(bar.v)}</span>
          <span>MA20 {fmt(bar.ma)}</span>
        </div>
        <Chart
          bars={bars}
          mode="캔들"
          large
          dots={dots}
          cursor={selected === bar.day ? cursor : undefined}
          markers={markers}
          selectDay={jump}
        />
        <div className="plotKey">
          <b className="up">▲ 매수</b>
          <b className="down">▼ 매도</b>
          <b className="scheduleSquare">■ 기업 일정</b>
          <b>● 이벤트</b>
        </div>
        <input
          aria-label="일봉 선택"
          aria-valuetext={bar.day}
          type="range"
          min={0}
          max={bars.length - 1}
          value={cursor}
          onChange={(e) => jump(+e.target.value)}
        />
        <small>
          {bars[0].day} ~ {bars.at(-1)?.day} · 보라색 선은 최대 20일 평균
        </small>
        <div className="row eventDays">
          <label htmlFor="eventDay">이벤트·일정</label>
          <select
            id="eventDay"
            disabled={!dates.length}
            value={dates.some((b) => b.day === selected) ? selected : ""}
            onChange={(e) => {
              choose(e.target.value);
              inspect(0);
            }}
          >
            <option value="" disabled>
              {dates.length ? "날짜 선택" : "기간 내 없음"}
            </option>
            {dates.reverse().map((b) => (
              <option key={b.day} value={b.day}>
                {b.day} ·{" "}
                {dots.get(b.day)?.dates.length ? "기업 일정" : "이벤트"}
              </option>
            ))}
          </select>
        </div>
        <small>
          미 동부 기준 · 일봉이 있는 날짜에만 표시합니다. 휴장일 이벤트는 아래
          목록에서 확인하세요.
        </small>
      </div>
      {extra}
      {matches.length > 0 && (
        <div className="eventMatches">
          {matches.map((m) => (
            <button
              key={m.id}
              aria-pressed={id === m.id}
              onClick={() => inspect(id === m.id ? 0 : m.id)}
            >
              <b>
                {m.symbol} · {m.kind} · 수익률 보기
              </b>
              <br />
              {m.title}
            </button>
          ))}
        </div>
      )}
      {active && (
        <article>
          {active.title}{" "}
          {active.link && (
            <a href={active.link} target="_blank" rel="noreferrer">
              원문 ↗
            </a>
          )}
          <Analysis key={active.id} s={symbol} id={active.id} />
        </article>
      )}
    </>
  );
}

function Detail({
  s,
  reload,
  version,
  openNote,
}: { s: Stock; reload: () => void } & ChartLinks) {
  const [bars, set] = useState<Bar[]>([]),
    [count, range] = useState(90),
    [peers, update] = useState<string[]>([]),
    [value, input] = useState("");
  const load = () =>
    api("peers/" + s.symbol).then((rows) =>
      update(rows.map((r: { peer: string }) => r.peer)),
    );
  useEffect(() => {
    load();
    api("chart?full=1&s=" + s.symbol).then(set);
  }, [s.symbol]);
  async function peer(peer: string, enabled: boolean) {
    try {
      await api("peers/" + s.symbol, { peer, enabled, name: peer });
      input("");
      load();
      reload();
    } catch {
      alert("티커를 확인하세요.");
    }
  }
  return (
    <>
      <small>
        {s.sector} / {s.industry}
      </small>
      <h2>
        {s.symbol} · {s.name}
      </h2>
      <div className="row">
        <b>{s.c ? "$" + fmt(s.c) : "일봉 대기 중"}</b>
        <small>
          {s.day} {s.src}
        </small>
        <select
          aria-label="차트 기간"
          value={count}
          onChange={(e) => range(+e.target.value)}
        >
          {[30, 90, 252, 0].map((n) => (
            <option key={n} value={n}>
              {n ? n + "거래일" : "전체"}
            </option>
          ))}
        </select>
      </div>
      <Events
        s={s.symbol}
        key={peers.join(",")}
        chart={(items, revision) => (
          <History
            version={version + "/" + revision}
            openNote={openNote}
            symbol={s.symbol}
            bars={bars.slice(-count)}
            items={items}
          />
        )}
      >
        <h3>주요 경쟁사</h3>
        <div className="row">
          {peers.map((p) => (
            <button title="제외" key={p} onClick={() => peer(p, false)}>
              {p} ×
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            peer(value.trim().toUpperCase(), true);
          }}
        >
          <input
            placeholder="추가할 티커"
            value={value}
            onChange={(e) => input(e.target.value)}
            required
          />
          <button>+ 추가</button>
        </form>
        <Finance s={s.symbol} />
      </Events>
    </>
  );
}
import { GroupSelect, Watchlists, type Watch } from "./Watchlists";
import { Journal } from "./Journal";
import { Portfolio } from "./Portfolio";
function App() {
  const [portfolio, showPortfolio] = useState(false);

  const [journal, review] = useState<{
    symbol: string;
    noteId?: number;
  } | null>(null);
  const [noteId, readNote] = useState<number>();

  const [lists, setLists] = useState<Watch[]>([]),
    [group, setGroup] = useState(0),
    [manager, manage] = useState<string | null>(null);
  const watch = lists.find((g) => g.id === group);
  async function refreshLists() {
    const data: Watch[] = await api("watchlists");
    setLists(data);
    setGroup((id) => (data.some((g) => g.id === id) ? id : 0));
  }
  useEffect(() => {
    refreshLists().catch(() => fail(true));
  }, []);
  function pickGroup(id: number) {
    setGroup(id);
    go(0);
  }

  const [calendar, showCalendar] = useState<{
    symbol: string;
    economic: boolean;
  } | null>(null);
  const [focus, compare] = useState(""),
    [peers, updatePeers] = useState<string[]>([]);
  const schedule = (symbol: string, economic = false) =>
    showCalendar({ symbol, economic });
  function focusOn(symbol: string) {
    showPortfolio(false);
    compare(symbol);
    updatePeers([]);
    choose("");
    chooseSector("");
    search("");
    open("");
    view(false);
    go(0);
    window.scrollTo(0, 0);
  }

  const [book, notebook] = useState<string | null>(null);
  const [rows, set] = useState<Stock[]>([]),
    [q, search] = useState(""),
    [sector, filter] = useState(""),
    [idx, choose] = useState(""),
    [sort, order] = useState<"cap" | "change" | "symbol" | "v" | "c">("cap"),
    [asc, direction] = useState(false),
    [industry, sub] = useState(""),
    [map, view] = useState(false),
    [mode, chart] = useState("스파크"),
    [page, go] = useState(0),
    [selected, open] = useState(""),
    [bars, draw] = useState<Bar[]>([]),
    [error, fail] = useState(false);
  const reload = () =>
    api("screen")
      .then((data) => {
        set(data);
        fail(false);
      })
      .catch(() => fail(true));
  useEffect(() => {
    reload();
    const t = setInterval(reload, 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!focus) return;
    let live = true;
    api("peers/" + focus)
      .then((data) => {
        if (live) updatePeers(data.map((p: { peer: string }) => p.peer));
      })
      .catch(() => live && fail(true));
    return () => {
      live = false;
    };
  }, [focus, rows]);
  const groups = new Map<string, Stock[]>();
  for (const s of rows) {
    const id = s.cik || s.symbol;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(s);
  }
  const all = [...groups.values()].map((g) => {
    const eligible = g.filter(
      (s) =>
        (!watch || watch.symbols.includes(s.symbol)) &&
        (!focus || s.symbol === focus || peers.includes(s.symbol)),
    );
    const base =
      eligible.find((s) => s.symbol === focus) ??
      eligible.find((s) => s.symbol === q.trim().toUpperCase()) ??
      eligible[0] ??
      g[0];
    return {
      ...base,
      indices: [
        ...new Set(g.flatMap((s) => s.indices.split(",")).filter(Boolean)),
      ].join(","),
    };
  });
  const filtered = all
    .filter(
      (s) =>
        (!watch || watch.symbols.includes(s.symbol)) &&
        (!focus || s.symbol === focus || peers.includes(s.symbol)) &&
        (!idx || s.indices.split(",").includes(idx)) &&
        (!sector || s.sector === sector) &&
        (!industry || s.industry === industry) &&
        [s.symbol, s.name, s.industry, s.sector, sectorLabel(s.sector)]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
    .sort((a, b) => {
      const av = a[sort],
        bv = b[sort];
      if (av == null || bv == null)
        return (
          Number(av == null) - Number(bv == null) ||
          a.symbol.localeCompare(b.symbol)
        );
      const diff =
        typeof av === "string" ? av.localeCompare(String(bv)) : av - Number(bv);
      return (asc ? diff : -diff) || a.symbol.localeCompare(b.symbol);
    });
  const pageCount = Math.max(1, Math.ceil(filtered.length / 25)),
    current = Math.min(page, pageCount - 1);
  const visible = filtered.slice(current * 25, current * 25 + 25);
  const params =
    portfolio || map ? "" : visible.map((s) => "s=" + s.symbol).join("&");
  const sectors = [
    ...new Set(rows.map((s) => s.sector).filter(Boolean)),
  ].sort();
  const industries = [
    ...new Set(
      rows
        .filter((s) => !sector || sector === s.sector)
        .map((s) => s.industry)
        .filter(Boolean),
    ),
  ].sort();
  function chooseSector(value: string) {
    filter(value);
    sub("");
    go(0);
  }
  const sorts = {
    cap: "시가총액",
    change: "등락률",
    v: "거래량",
    c: "종가",
    symbol: "기업",
  };
  function sortBy(k: keyof typeof sorts) {
    direction(k === sort ? !asc : k === "symbol");
    order(k);
    go(0);
  }
  function column(k: keyof typeof sorts) {
    return (
      <th aria-sort={sort === k ? (asc ? "ascending" : "descending") : "none"}>
        <button className="sortButton" onClick={() => sortBy(k)}>
          {sorts[k]} {sort === k ? (asc ? "↑" : "↓") : "↕"}
        </button>
      </th>
    );
  }
  useEffect(() => {
    if (!selected || book !== null || manager !== null || journal || calendar)
      return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") open("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, book, calendar, manager, journal]);
  useEffect(() => {
    let active = true;
    if (params)
      api("chart?" + params)
        .then((v) => active && draw(v))
        .catch(() => active && draw([]));
    return () => {
      active = false;
    };
  }, [params, rows]);
  const stock = rows.find((s) => s.symbol === selected);
  return (
    <>
      <header>
        <div>
          <span className="mark">⌁</span>
          <strong>Cuevest</strong>
          <span className="nav">{portfolio ? "포트폴리오" : "종목 탐색"}</span>
          <span className="spacer" />
          <small>●　LOCAL</small>
          <ThemePicker />
          <Status />
        </div>
      </header>
      <main>
        <nav className="worknav">
          <button
            aria-pressed={portfolio}
            onClick={() => showPortfolio(!portfolio)}
          >
            {portfolio ? "← 종목 탐색" : "포트폴리오"}
          </button>
          <button onClick={() => notebook("")}>분석 노트</button>
          <button onClick={() => review({ symbol: "" })}>매매 복기</button>
          <button onClick={() => schedule(focus)}>
            {focus ? focus + " · 경쟁사 일정" : "기업 일정"}
          </button>
          <button onClick={() => schedule("", true)}>경제 캘린더</button>
          {!portfolio && (
            <GroupSelect lists={lists} id={group} onChange={pickGroup} />
          )}
          <button onClick={() => manage("")}>★ 관심 그룹</button>
        </nav>
        {manager !== null && (
          <Watchlists
            lists={lists}
            stock={manager}
            rows={rows}
            close={() => manage(null)}
            refresh={async () => {
              await refreshLists();
              await reload();
            }}
            apply={(id) => {
              focusOn("");
              pickGroup(id);
              manage(null);
            }}
          />
        )}
        {focus && (
          <div className="row focusbar">
            <b>{focus} · 경쟁사 비교</b>
            <small>{peers.length}개 경쟁 종목</small>
            <span className="spacer" />
            <button onClick={() => focusOn("")}>비교 해제 ×</button>
          </div>
        )}
        {calendar && (
          <Calendar
            {...calendar}
            lists={lists}
            initialGroup={group}
            close={() => showCalendar(null)}
            open={(s) => {
              showCalendar(null);
              open(s);
            }}
          />
        )}
        {journal && (
          <Journal
            {...journal}
            rows={rows}
            close={() => review(null)}
            openNote={(symbol, id) => {
              review(null);
              readNote(id);
              notebook(symbol);
            }}
          />
        )}
        {book !== null && (
          <Notebook
            rows={rows}
            symbol={book}
            initialId={noteId}
            journal={(symbol, id) => {
              notebook(null);
              readNote(undefined);
              review({ symbol, noteId: id });
            }}
            close={() => {
              notebook(null);
              readNote(undefined);
            }}
          />
        )}
        {portfolio ? (
          <Portfolio
            active={!journal && !book && !stock}
            journal={(symbol) => review({ symbol })}
            open={(s) =>
              rows.some((r) => r.symbol === s) ? open(s) : review({ symbol: s })
            }
          />
        ) : (
          <>
            <div className="row heading">
              <h1>미국 주식</h1>
              <small>
                {all.length}개 기업 · {rows.length}개 종목
              </small>
              <span className="spacer" />
              <input
                type="search"
                aria-label="종목 검색"
                placeholder="티커, 기업명, 세부 업종 검색"
                value={q}
                onChange={(e) => {
                  search(e.target.value);
                  go(0);
                }}
              />
            </div>
            {error ? (
              <p>서버 연결 실패</p>
            ) : rows.length && !rows.some((s) => s.c) ? (
              <p>
                아직 수집된 일봉이 없습니다. 데이터 연결 전에도 기업과 경쟁사를
                탐색할 수 있습니다.
              </p>
            ) : null}
            <section className="explore">
              <div className="toolbar">
                <div className="tabs" aria-label="보기 방식">
                  <button aria-pressed={!map} onClick={() => view(false)}>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                    >
                      <path
                        stroke="currentColor"
                        strokeWidth="1.6"
                        d="M1 3h2m2 0h10M1 8h2m2 0h10M1 13h2m2 0h10"
                      />
                    </svg>
                    목록
                  </button>
                  <button aria-pressed={map} onClick={() => view(true)}>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                    >
                      <path
                        fill="currentColor"
                        d="M1 1h6v14H1zM8.5 1H15v8H8.5zM8.5 10.5H15V15H8.5z"
                      />
                    </svg>
                    섹터 맵
                  </button>
                </div>
                <small>{filtered.length}개 기업</small>
                <span className="spacer" />
                <div className="indices">
                  {Object.entries({ "": "전체", ...indexes }).map(([k, v]) => (
                    <button
                      key={k}
                      aria-pressed={idx === k}
                      onClick={() => {
                        choose(k);
                        go(0);
                      }}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <div className="filters">
                <select
                  aria-label="섹터"
                  value={sector}
                  onChange={(e) => chooseSector(e.target.value)}
                >
                  <option value="">전체 섹터</option>
                  {sectors.map((k) => (
                    <option value={k} key={k}>
                      {sectorLabel(k)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="세부 업종"
                  value={industry}
                  onChange={(e) => {
                    sub(e.target.value);
                    go(0);
                  }}
                >
                  <option value="">전체 업종</option>
                  {industries.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                {!map && (
                  <>
                    <select
                      value={sort}
                      aria-label="정렬 기준"
                      onChange={(e) =>
                        sortBy(e.target.value as keyof typeof sorts)
                      }
                    >
                      {Object.entries(sorts).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}순
                        </option>
                      ))}
                    </select>
                    <button
                      className="direction"
                      aria-label={
                        asc
                          ? "오름차순, 내림차순으로 전환"
                          : "내림차순, 오름차순으로 전환"
                      }
                      onClick={() => {
                        direction(!asc);
                        go(0);
                      }}
                    >
                      {asc ? "↑" : "↓"}
                    </button>
                    <select
                      aria-label="차트 종류"
                      value={mode}
                      onChange={(e) => chart(e.target.value)}
                    >
                      {["스파크", "캔들", "추세선"].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </>
                )}
                {(idx || sector || industry || q || group > 0) && (
                  <button
                    onClick={() => {
                      pickGroup(0);
                      choose("");
                      chooseSector("");
                      search("");
                    }}
                  >
                    초기화
                  </button>
                )}
              </div>
              {!filtered.length ? (
                <p>
                  {!rows.length
                    ? "종목 데이터를 확인하고 있습니다."
                    : "조건에 맞는 기업이 없습니다."}
                </p>
              ) : map ? (
                <MarketMap
                  rows={filtered}
                  open={open}
                  focus={chooseSector}
                  sector={sector}
                />
              ) : (
                <>
                  <div className="scroll">
                    <table className="stocks">
                      <thead>
                        <tr>
                          {column("symbol")}
                          <th>섹터 / 세부 업종</th>
                          <th>소속 지수</th>
                          {column("cap")}
                          {column("c")}
                          {column("change")}
                          {column("v")}
                          <th>최근 90거래일</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visible.map((s) => (
                          <tr key={s.symbol} onClick={() => open(s.symbol)}>
                            <td>
                              <button
                                className="ticker"
                                aria-label={s.symbol + " 상세"}
                              >
                                {s.symbol}
                              </button>
                              <small title={s.name}>{s.name}</small>
                            </td>
                            <td>
                              {sectorLabel(s.sector)}
                              <small title={s.industry}>{s.industry}</small>
                            </td>
                            <td>
                              {s.indices
                                ? s.indices
                                    .split(",")
                                    .map((k) => <em key={k}>{indexes[k]}</em>)
                                : "경쟁사"}
                            </td>
                            <td
                              data-label="시가총액"
                              title={
                                s.cap_source
                                  ? s.cap_source + " · " + s.cap_date
                                  : "시총 미확인"
                              }
                            >
                              {capLabel(s.cap)}
                            </td>
                            <td data-label="종가">
                              {s.c == null ? "—" : "$" + fmt(s.c)}
                              <small title={s.day}>
                                {s.src} {s.day?.slice(5)}
                              </small>
                            </td>
                            <td
                              className={
                                !s.change
                                  ? "muted"
                                  : s.change > 0
                                    ? "up"
                                    : "down"
                              }
                            >
                              {s.change == null
                                ? "—"
                                : (s.change > 0 ? "+" : "") +
                                  fmt(s.change) +
                                  "%"}
                            </td>
                            <td data-label="거래량">
                              {s.v === null ? "—" : fmt(Math.round(s.v))}
                            </td>
                            <td>
                              <Chart
                                bars={bars.filter((b) => b.symbol === s.symbol)}
                                mode={mode}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <footer>
                    {filtered.length}개 기업 <span className="spacer" />
                    <button disabled={!current} onClick={() => go(current - 1)}>
                      이전
                    </button>
                    {current + 1} / {pageCount}
                    <button
                      disabled={current + 1 >= pageCount}
                      onClick={() => go(current + 1)}
                    >
                      다음
                    </button>
                  </footer>
                </>
              )}
            </section>
          </>
        )}
      </main>
      {stock && (
        <div className="mask" onClick={() => open("")}>
          <aside onClick={(e) => e.stopPropagation()}>
            <button className="close" onClick={() => open("")}>
              닫기 ×
            </button>
            {groups.get(stock.cik || stock.symbol)!.map((s) => (
              <button key={s.symbol} onClick={() => open(s.symbol)}>
                {s.symbol}
              </button>
            ))}
            <div className="row worknav">
              <button onClick={() => manage(stock.symbol)}>★ 관심 그룹</button>
              <button onClick={() => notebook(stock.symbol)}>분석 노트</button>
              <button onClick={() => review({ symbol: stock.symbol })}>
                매매 복기
              </button>
              <button onClick={() => focusOn(stock.symbol)}>
                경쟁사만 함께 보기
              </button>
              <button onClick={() => schedule(stock.symbol)}>
                경쟁사 일정
              </button>
            </div>
            <hr />
            <Detail
              key={selected}
              s={stock}
              reload={reload}
              version={String(!!journal || book !== null)}
              openNote={(id) => {
                readNote(id);
                notebook(stock.symbol);
              }}
            />
          </aside>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
