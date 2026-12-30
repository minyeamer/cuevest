import { Presets } from "./Presets";
import {
  useListSession,
  useResume,
  useTabState,
} from "../../shared/listSession";
import { StockTable, indexes } from "./StockTable";
import { Columns } from "./Columns";
import { Screener } from "./Screener";
import { Select } from "../../shared/ui/Controls";
import { MarketMap } from "./MarketMap";
import { sectorLabel } from "../../shared/labels";
import type { useExplorer } from "./useExplorer";
export function Explorer({
  model,
  group,
  pickGroup,
  groupIds,
  groupPicker,
}: {
  model: ReturnType<typeof useExplorer>;
  group: number;
  groupIds: number[];
  groupPicker: React.ReactNode;
  pickGroup: (id: number) => void;
}) {
  const {
    screen,
    rows,
    all,
    q,
    search,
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
  } = model;
  useListSession();
  useResume(map && !!filtered.length, -1);
  const { columns } = screen;
  const [presets, showPresets] = useTabState("/", "presets", false);
  return (
    <>
      <div className="row heading">
        <h1>미국 주식</h1>
        <small>
          {all.length}개 기업 · {rows.length}개 종목
        </small>
        <span className="spacer" />
        {groupPicker}
        <input
          type="search"
          aria-label="종목 검색"
          placeholder="티커, 기업명, 세부 업종 검색"
          value={q}
          onChange={(e) => {
            search(e.target.value);
          }}
        />
      </div>
      {error ? (
        <p role="alert">
          {rows.length
            ? "갱신에 실패해 이전 종목 정보를 표시합니다."
            : "종목 정보를 불러오지 못했습니다."}{" "}
          <button onClick={model.reload}>다시 시도</button>
        </p>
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
          <div className="filterActions">
            {!map && (
              <button
                aria-expanded={columns.open}
                onClick={() => columns.toggle(!columns.open)}
              >
                열 설정
                {columns.extra.length ? " · " + columns.extra.length : ""}
              </button>
            )}
            <button
              aria-expanded={screen.expanded}
              onClick={() => screen.toggle(!screen.expanded)}
            >
              상세 필터{screen.rules.length ? " · " + screen.rules.length : ""}
            </button>
            <button
              aria-expanded={presets}
              onClick={() => showPresets(!presets)}
            >
              프리셋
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
        </div>
        {presets && (
          <Presets
            model={model}
            group={group}
            groupIds={groupIds}
            pickGroup={pickGroup}
            close={() => showPresets(false)}
          />
        )}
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
        {screen.portfolioUnavailable && (
          <p role="status">
            포트폴리오 수익률 이력이 부족합니다. 비교 기간을 줄이거나
            매매·입출금 기록과 잔고를 확인하세요.
          </p>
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
          <StockTable
            model={model}
            groupReady={!group || groupIds.includes(group)}
          />
        )}
      </section>
    </>
  );
}
