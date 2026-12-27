import { Columns } from "./Columns";
import { Screener, Measurements } from "./Screener";
import { Select } from "../../shared/ui/Controls";
import { fmt } from "../../shared/format";
import { MarketMap } from "./MarketMap";
import { sectorLabel, capLabel } from "../../shared/labels";
import { Chart } from "../../shared/chart/Chart";
import type { useExplorer } from "./useExplorer";
const indexes: Record<string, string> = {
  SP500: "S&P 500",
  NDX: "Nasdaq-100",
  DJIA: "Dow 30",
};
export function Explorer({
  model,
  group,
  pickGroup,
}: {
  model: ReturnType<typeof useExplorer>;
  group: number;
  pickGroup: (id: number) => void;
}) {
  const {
    screen,
    rows,
    all,
    q,
    search,
    go,
    error,
    map,
    view,
    filtered,
    idx,
    choose,
    sector,
    chooseSector,
    sectors,
    industry,
    sub,
    industries,
    sort,
    sortBy,
    sorts,
    direction,
    asc,
    mode,
    chart,
    open,
    visible,
    bars,
    current,
    pageCount,
  } = model;
  const { columns, columnValues } = screen;
  const hidden = (k: string) => columns.hidden.includes(k);
  function column(k: keyof typeof sorts) {
    return (
      <th
        hidden={hidden(k)}
        aria-sort={
          screen.rank === null && sort === k
            ? asc
              ? "ascending"
              : "descending"
            : "none"
        }
      >
        <button className="sortButton" onClick={() => sortBy(k)}>
          {sorts[k]}{" "}
          {screen.rank === null && sort === k ? (asc ? "↑" : "↓") : "↕"}
        </button>
      </th>
    );
  }
  return (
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
          아직 수집된 일봉이 없습니다. 데이터 연결 전에도 기업과 경쟁사를 탐색할
          수 있습니다.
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
          <Select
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
          </Select>
          <Select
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
          </Select>
          {!map && (
            <>
              <Select
                value={
                  screen.rank === null
                    ? sort
                    : typeof screen.rank === "string"
                      ? "col:" + screen.rank
                      : "custom"
                }
                aria-label="정렬 기준"
                onChange={(e) =>
                  e.target.value.startsWith("col:")
                    ? screen.rankBy(e.target.value.slice(4))
                    : sortBy(e.target.value as keyof typeof sorts)
                }
              >
                {typeof screen.rank === "number" && (
                  <option value="custom" disabled>
                    상세 조건순
                  </option>
                )}
                {columns.extra.map((c) => (
                  <option key={c.name} value={"col:" + c.name}>
                    {c.name}순
                  </option>
                ))}
                {Object.entries(sorts).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}순
                  </option>
                ))}
              </Select>
              <button
                className="direction"
                aria-label={
                  (screen.rank === null ? asc : screen.ascending)
                    ? "오름차순, 내림차순으로 전환"
                    : "내림차순, 오름차순으로 전환"
                }
                onClick={() => {
                  if (screen.rank !== null) {
                    screen.rankBy(screen.rank);
                    return;
                  }
                  direction(!asc);
                  go(0);
                }}
              >
                {(screen.rank === null ? asc : screen.ascending) ? "↑" : "↓"}
              </button>
              <Select
                aria-label="차트 종류"
                value={mode}
                onChange={(e) => chart(e.target.value)}
              >
                {["스파크", "캔들", "추세선"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </Select>
            </>
          )}
          {!map && (
            <button
              aria-expanded={columns.open}
              onClick={() => columns.toggle(!columns.open)}
            >
              열 설정{columns.extra.length ? " · " + columns.extra.length : ""}
            </button>
          )}
          <button
            aria-expanded={screen.expanded}
            onClick={() => screen.toggle(!screen.expanded)}
          >
            상세 필터{screen.rules.length ? " · " + screen.rules.length : ""}
          </button>
          {(screen.rules.length > 0 ||
            idx ||
            sector ||
            industry ||
            q ||
            group > 0) && (
            <button
              onClick={() => {
                screen.update([], false);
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
        {!map && columns.open && (
          <Columns
            m={columns}
            clearRank={() => {
              if (typeof screen.rank === "string") screen.sort(null);
            }}
          />
        )}
        <Screener m={screen} />
        {!map &&
          columns.extra.length > 0 &&
          screen.loading &&
          !screen.error && (
            <small className="columnLoad">지표 열을 계산하고 있습니다.</small>
          )}
        {screen.active && screen.error && (
          <p role="alert">
            상세 지표 갱신 실패{" "}
            <button onClick={screen.retry}>다시 시도</button>
          </p>
        )}
        {screen.rules.length > 0 && (!screen.ready || screen.loading) ? (
          <p>
            {!screen.ready
              ? "상세 필터 입력을 확인하세요."
              : screen.error
                ? "지표를 불러올 수 없습니다."
                : "지표를 불러오는 중입니다."}
          </p>
        ) : !filtered.length ? (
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
                    <th hidden={hidden("sector")}>섹터 / 세부 업종</th>
                    <th hidden={hidden("indices")}>소속 지수</th>
                    {column("cap")}
                    {column("c")}
                    {column("change")}
                    {column("v")}
                    <th hidden={hidden("chart")}>최근 90거래일</th>
                    {columns.extra.map((c) => (
                      <th
                        className="metricColumn"
                        key={c.name}
                        aria-sort={
                          screen.rank === c.name
                            ? screen.ascending
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        <button
                          className="sortButton"
                          title={c.source}
                          onClick={() => screen.rankBy(c.name)}
                        >
                          {c.name}{" "}
                          {screen.rank === c.name
                            ? screen.ascending
                              ? "↑"
                              : "↓"
                            : "↕"}
                        </button>
                      </th>
                    ))}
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
                        <Measurements m={screen} symbol={s.symbol} />
                      </td>
                      <td hidden={hidden("sector")}>
                        {sectorLabel(s.sector)}
                        <small title={s.industry}>{s.industry}</small>
                      </td>
                      <td hidden={hidden("indices")}>
                        {s.indices
                          ? s.indices
                              .split(",")
                              .map((k) => <em key={k}>{indexes[k]}</em>)
                          : "경쟁사"}
                      </td>
                      <td
                        hidden={hidden("cap")}
                        data-label="시가총액"
                        title={
                          s.cap_source
                            ? s.cap_source + " · " + s.cap_date
                            : "시총 미확인"
                        }
                      >
                        {capLabel(s.cap)}
                      </td>
                      <td hidden={hidden("c")} data-label="종가">
                        {s.c == null ? "—" : "$" + fmt(s.c)}
                        <small title={s.day}>
                          {s.src} {s.day?.slice(5)}
                        </small>
                      </td>
                      <td
                        hidden={hidden("change")}
                        className={
                          !s.change ? "muted" : s.change > 0 ? "up" : "down"
                        }
                      >
                        {s.change == null
                          ? "—"
                          : (s.change > 0 ? "+" : "") + fmt(s.change) + "%"}
                      </td>
                      <td hidden={hidden("v")} data-label="거래량">
                        {s.v === null ? "—" : fmt(Math.round(s.v))}
                      </td>
                      <td hidden={hidden("chart")}>
                        {!hidden("chart") && (
                          <Chart
                            bars={bars.filter((b) => b.symbol === s.symbol)}
                            mode={mode}
                          />
                        )}
                      </td>
                      {columns.extra.map((c) => {
                        const value = columnValues.get(c.name)?.get(s.symbol);
                        return (
                          <td
                            key={c.name}
                            className="metricColumn"
                            data-label={c.name}
                            title={c.source}
                          >
                            {value == null
                              ? "—"
                              : value.toLocaleString("en-US", {
                                  maximumFractionDigits: 4,
                                })}
                          </td>
                        );
                      })}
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
  );
}
