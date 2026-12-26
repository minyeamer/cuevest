import { ThemePicker } from "./ThemePicker";
import { Status } from "./Status";
import { Events } from "./Events";
import { Finance } from "./Finance";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
type Stock = {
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
function Chart({
  bars,
  mode,
  large = false,
}: {
  bars: Bar[];
  mode: string;
  large?: boolean;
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
      viewBox={`0 0 ${w} ${h}`}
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
    </svg>
  );
}
function Detail({ s, reload }: { s: Stock; reload: () => void }) {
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
        <select value={count} onChange={(e) => range(+e.target.value)}>
          {[30, 90, 252, 0].map((n) => (
            <option key={n} value={n}>
              {n ? n + "거래일" : "전체"}
            </option>
          ))}
        </select>
      </div>
      <div className="plot">
        <Chart bars={bars.slice(-count)} mode="캔들" large />
      </div>
      <small>
        {bars.slice(-count)[0]?.day}　
        {bars.length ? "~ " + bars.at(-1)?.day : ""}
        {bars.length > 1 && " · 보라색 선은 최근 최대 20거래일 평균"}
      </small>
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
      <Events s={s.symbol} />
    </>
  );
}
function App() {
  const [rows, set] = useState<Stock[]>([]),
    [q, search] = useState(""),
    [sector, filter] = useState(""),
    [idx, choose] = useState(""),
    [sort, order] = useState("symbol"),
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
  const groups = new Map<string, Stock[]>();
  for (const s of rows) {
    const id = s.cik || s.symbol;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(s);
  }
  const all = [...groups.values()].map(
    (g) => g.find((s) => s.symbol === q.toUpperCase()) || g[0],
  );
  const filtered = all
    .filter(
      (s) =>
        (!idx || s.indices.includes(idx)) &&
        (!sector || s.sector === sector) &&
        [s.symbol, s.name, s.industry]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "symbol"
        ? a.symbol.localeCompare(b.symbol)
        : sort === "v"
          ? (b.v ?? -1) - (a.v ?? -1)
          : (b.change ?? -999) - (a.change ?? -999),
    );
  const visible = filtered.slice(page * 25, page * 25 + 25),
    params = visible.map((s) => "s=" + s.symbol).join("&");
  useEffect(() => {
    let active = true;
    if (params) api("chart?" + params).then((v) => active && draw(v));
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
          <span className="nav">종목 탐색</span>
          <span className="spacer" />
          <small>●　LOCAL</small>
          <ThemePicker />
          <Status />
        </div>
      </header>
      <main>
        <div className="row">
          <h1>미국 주식</h1>
          <small>
            {all.length}개 기업 · {rows.length}개 종목
          </small>
          <span className="spacer" />
          <input
            type="search"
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
        <section>
          <div className="row tools">
            {Object.entries({ "": "전체", ...indexes }).map(([k, v]) => (
              <button
                className={idx === k ? "active" : ""}
                key={k}
                onClick={() => {
                  choose(k);
                  go(0);
                }}
              >
                {v}
              </button>
            ))}
            <span className="spacer" />
            <select
              value={sector}
              onChange={(e) => {
                filter(e.target.value);
                go(0);
              }}
            >
              <option value="">전체 섹터</option>
              {[...new Set(rows.map((s) => s.sector))].sort().map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <select value={mode} onChange={(e) => chart(e.target.value)}>
              {["스파크", "캔들", "추세선"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th onClick={() => order("symbol")}>기업 ↕</th>
                  <th>섹터 / 세부 업종</th>
                  <th>소속 지수</th>
                  <th>종가 ($)</th>
                  <th
                    onClick={() => {
                      order("change");
                      go(0);
                    }}
                  >
                    등락률 ↓
                  </th>
                  <th
                    onClick={() => {
                      order("v");
                      go(0);
                    }}
                  >
                    거래량 ↓
                  </th>
                  <th>최근 90거래일</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => (
                  <tr key={s.symbol} onClick={() => open(s.symbol)}>
                    <td>
                      <b>{s.symbol}</b>
                      <small title={s.name}>{s.name}</small>
                    </td>
                    <td>
                      {s.sector}
                      <small title={s.industry}>{s.industry}</small>
                    </td>
                    <td>
                      {s.indices
                        ? s.indices
                            .split(",")
                            .map((k) => <em key={k}>{indexes[k]}</em>)
                        : "경쟁사"}
                    </td>
                    <td>
                      {fmt(s.c)}
                      <small title={s.day}>
                        {s.src} {s.day?.slice(5)}
                      </small>
                    </td>
                    <td
                      className={
                        !s.change ? "muted" : s.change > 0 ? "up" : "down"
                      }
                    >
                      {s.change == null
                        ? "—"
                        : (s.change > 0 ? "+" : "") + fmt(s.change) + "%"}
                    </td>
                    <td>{fmt(s.v)}</td>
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
            <button disabled={!page} onClick={() => go(page - 1)}>
              이전
            </button>
            {page + 1} / {Math.max(1, Math.ceil(filtered.length / 25))}
            <button
              disabled={(page + 1) * 25 >= filtered.length}
              onClick={() => go(page + 1)}
            >
              다음
            </button>
          </footer>
        </section>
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
            <hr />
            <Detail key={selected} s={stock} reload={reload} />
          </aside>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
