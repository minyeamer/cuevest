import { resume, useListSession, useTabState } from "../../shared/listSession";
import { Select } from "../../shared/ui/Controls";
import { useState, useEffect, useRef } from "react";
import { api } from "../../shared/api";
import { sectorLabel } from "../../shared/labels";
import type { Stock } from "../../shared/market";
import { Headline } from "../../shared/news/Headline";

import {
  publicationTime,
  recentDays,
  type Story,
} from "../../shared/news/story";
import { Returns, ReturnSort } from "./Returns";
import { VirtualFeed } from "./VirtualFeed";
type Props = {
  rows: Stock[];
  group: number;
  groupRevision?: number;
  open: (s: string, story: Story) => void;
  groups: React.ReactNode;
};
export function News({ rows, group, groupRevision, open, groups }: Props) {
  const pending = useListSession();
  const [sector, choose] = useTabState("/news", "sector", "");
  const [unique, toggle] = useTabState("/news", "unique", false);
  const [days, select] = useTabState("/news", "days", 0);
  const [order, sort] = useTabState("/news", "order", "abs");
  const [stars, rate] = useTabState("/news", "stars", "3");
  const [revision, refresh] = useState(0);
  const reload = useRef(false);
  const sectors = [...new Set(rows.map((s) => s.sector || "-"))].sort();
  const [query, search] = useTabState("/news", "query", "");
  const [term, apply] = useState(query.trim());
  const [period, preset] = useTabState("/news", "period", "");
  const [{ from, to }, dates] = useTabState("/news", "dates", {
    from: "",
    to: "",
  });
  useEffect(() => {
    if (period && period !== "custom") dates(recentDays(+period));
  }, []);
  const invalid = !!from && !!to && from > to;
  useEffect(() => {
    const timer = setTimeout(() => apply(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const params = new URLSearchParams({
    sector,
    ...(days ? { days: String(days), order, unique: unique ? "1" : "0" } : {}),
    stars,
    from,
    to,
    q: term,
    group: String(group),
  }).toString();
  const original = useRef(params);
  return (
    <section className="newsRoom">
      <div className="coverageHeading">
        <h1>기업 뉴스</h1>
        <button
          onClick={() => {
            reload.current = true;
            refresh((n) => n + 1);
          }}
        >
          새로고침
        </button>
      </div>
      <div className="feedFilters">
        <div className="row feedSearch">
          <input
            type="search"
            aria-label="기업 뉴스 검색"
            placeholder="티커, 기업명, 뉴스 제목 검색"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <Select
            aria-label="뉴스 기간"
            value={period}
            onChange={(e) => {
              const p = e.target.value;
              preset(p);
              if (p !== "custom")
                dates(p ? recentDays(+p) : { from: "", to: "" });
            }}
          >
            <option value="">전체 기간</option>
            <option value="1">오늘</option>
            <option value="7">최근 7일</option>
            <option value="30">최근 30일</option>
            <option value="90">최근 90일</option>
            <option value="custom">직접 지정</option>
          </Select>
          {period === "custom" && (
            <>
              <label>
                시작일
                <input
                  type="date"
                  value={from}
                  onChange={(e) => dates({ from: e.target.value, to })}
                />
              </label>
              <label>
                종료일
                <input
                  type="date"
                  value={to}
                  onChange={(e) => dates({ from, to: e.target.value })}
                />
              </label>
            </>
          )}
        </div>
        <div className="row">
          <Select
            value={sector}
            aria-label="뉴스 섹터"
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">전체 섹터</option>
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s === "-" ? "미분류" : sectorLabel(s)}
              </option>
            ))}
          </Select>
          {groups}
          <Select
            value={stars}
            aria-label="뉴스 별점"
            onChange={(e) => rate(e.target.value)}
          >
            <option value="3">★★★ 주요 뉴스</option>
            <option value="2">★★ 직접 언급·비교</option>
            <option value="1">★ 기업명 미확인</option>
            <option value="all">전체 별점</option>
          </Select>
        </div>
        <ReturnSort
          days={days}
          order={order}
          select={select}
          sort={sort}
          unique={unique}
          toggle={toggle}
        />
      </div>
      <p className="scoreHelp">
        게시 직전 종가 대비 각 거래일 종가 · 장중·장후 기사는 다음 거래일부터
        계산 · — 기간 미경과 또는 시세 없음
        {days > 0 && (
          <>
            <br />
            {unique
              ? "종목마다 현재 정렬에서 가장 앞선 기사만 표시합니다."
              : "필터에 맞는 전체 뉴스를 종목별로 정렬합니다."}{" "}
            등락률이 없는 기사는 마지막에 표시합니다.
          </>
        )}
        <br />
        미국 동부 기준 · 영문 원제와 저장된 한국어 번역을 검색합니다. 화면
        근처의 공개 제목은 Google로 자동 번역합니다.
      </p>
      {invalid ? (
        <p role="alert">종료일이 시작일보다 빠릅니다.</p>
      ) : group && groupRevision === undefined ? (
        <p role="status">관심 그룹을 확인하고 있습니다.</p>
      ) : (
        <Feed
          key={params + ":" + revision + ":" + groupRevision}
          restoring={pending && !revision && original.current === params}
          reload={reload}
          days={days}
          params={params}
          rows={rows}
          open={open}
        />
      )}
    </section>
  );
}
function Feed({
  restoring,
  reload,
  days,
  params,
  rows,
  open,
}: Pick<Props, "rows" | "open"> & {
  restoring: boolean;
  params: string;
  days: number;
  reload: React.RefObject<boolean>;
}) {
  const [items, set] = useState<Story[]>([]);
  const [next, cursor] = useState("");
  const [before, page] = useState("");
  const [loading, wait] = useState(true);
  const [error, fail] = useState(false);
  const [retry, again] = useState(0);
  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    wait(true);
    fail(false);
    const force = reload.current;
    reload.current = false;
    api(
      "news?" +
        (force ? "refresh=1&" : "") +
        params +
        "&before=" +
        encodeURIComponent(before),
      undefined,
      controller.signal,
    )
      .then((data) => {
        if (live) {
          set((old) => [...old, ...data.items]);
          cursor(data.next);
        }
      })
      .catch(() => live && fail(true))
      .finally(() => live && wait(false));
    return () => {
      live = false;
      controller.abort();
    };
  }, [params, before, retry]);
  const anchor = items.findIndex((i) => String(i.id) === resume?.key);
  // Fetch only through the saved viewport, with a bounded fallback for removed articles.
  const replay = !!(
    restoring &&
    resume?.y &&
    resume.key &&
    (anchor < 0 || items.length - anchor < 15) &&
    items.length <= resume.index + 24 &&
    next
  );
  useEffect(() => {
    if (replay && !loading && !error && next !== before) page(next);
  }, [replay, loading, error, next, before]);
  const stocks = new Map(rows.map((s) => [s.symbol, s]));
  return (
    <>
      <VirtualFeed
        items={replay ? [] : items}
        restoreIndex={restoring ? anchor : -1}
        ready={restoring && !replay && !!items.length}
        loadMore={
          !loading && !error && next && next !== before
            ? () => page(next)
            : undefined
        }
        render={(i, ordinal) => {
          const stock = stocks.get(i.symbol);
          const time = publicationTime(i.stamp);
          return (
            <article
              data-resume={i.id}
              data-ordinal={ordinal}
              className="newsCard"
              key={i.id}
              data-stars={i.stars}
            >
              <div className="newsMeta">
                <span className="newsScore">
                  {"★".repeat(i.stars)}
                  {"☆".repeat(3 - i.stars)}
                </span>
                <b>{sectorLabel(stock?.sector || "")}</b>
                <time dateTime={i.stamp} title={time.kst}>
                  {time.et}
                </time>
              </div>
              <div className="newsIssuer">
                <button onClick={() => open(i.symbol, i)}>{i.symbol}</button>
                {stock?.name}
              </div>
              <Headline
                item={{ ...i, src: "Finnhub" }}
                onSelect={() => open(i.symbol, i)}
              />
              <Returns item={i} days={days} />
              <div className="newsFoot">
                <small>{i.reason}</small>
                {i.link && (
                  <a href={i.link} target="_blank" rel="noreferrer">
                    원문 ↗
                  </a>
                )}
              </div>
              {i.related.length > 1 && (
                <div className="row newsRelated">
                  <small>관련 종목</small>
                  {i.related
                    .filter((s) => s !== i.symbol)
                    .map((s) => (
                      <button key={s} onClick={() => open(s, i)}>
                        {s}
                      </button>
                    ))}
                </div>
              )}
            </article>
          );
        }}
      />
      {loading ? (
        <p role="status">
          {restoring
            ? "이전에 읽던 뉴스 위치를 불러오고 있습니다."
            : days && !items.length
              ? "전체 기사에서 등락률을 계산하고 있습니다."
              : "뉴스를 불러오는 중입니다."}
        </p>
      ) : error ? (
        <p role="alert">
          뉴스를 불러오지 못했습니다.{" "}
          <button onClick={() => again((n) => n + 1)}>다시 시도</button>
        </p>
      ) : !items.length ? (
        <p>
          조건에 맞는 기사가 없습니다. 검색어·기간 또는 필터를 변경해 보세요.
        </p>
      ) : (
        !next && (
          <p className="feedEnd">
            조건에 맞는 뉴스는 총 {items.length}건입니다.
          </p>
        )
      )}
    </>
  );
}
