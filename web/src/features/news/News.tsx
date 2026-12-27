import { useState, useEffect } from "react";
import { api } from "../../shared/api";
import { sectorLabel } from "../../shared/labels";
import type { Stock } from "../../shared/market";
import { Headline } from "../../shared/news/Headline";

import {
  publicationTime,
  recentDays,
  type Story,
} from "../../shared/news/story";
import { VirtualFeed } from "./VirtualFeed";
type Props = {
  rows: Stock[];
  group: number;
  open: (s: string, story: Story) => void;
  groups: React.ReactNode;
};
export function News({ rows, group, open, groups }: Props) {
  const [sector, choose] = useState("");
  const [stars, rate] = useState("3");
  const [revision, refresh] = useState(0);
  const sectors = [...new Set(rows.map((s) => s.sector || "-"))].sort();
  const [query, search] = useState("");
  const [term, apply] = useState("");
  const [period, preset] = useState("");
  const [{ from, to }, dates] = useState({ from: "", to: "" });
  const invalid = !!from && !!to && from > to;
  useEffect(() => {
    const timer = setTimeout(() => apply(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const params = new URLSearchParams({
    sector,
    stars,
    from,
    to,
    q: term,
    group: String(group),
  }).toString();
  return (
    <section className="newsRoom">
      <div className="coverageHeading">
        <h1>기업 뉴스</h1>
        <button onClick={() => refresh((n) => n + 1)}>새로고침</button>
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
          <select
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
          </select>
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
          <select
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
          </select>
          {groups}
          <select
            value={stars}
            aria-label="뉴스 별점"
            onChange={(e) => rate(e.target.value)}
          >
            <option value="3">★★★ 주요 뉴스</option>
            <option value="2">★★ 직접 언급·비교</option>
            <option value="1">★ 기업명 미확인</option>
            <option value="all">전체 별점</option>
          </select>
        </div>
      </div>
      <p className="scoreHelp">
        미국 동부 기준 · 최신순 · 영문 원제와 저장된 한국어 번역을 검색합니다.
        화면 근처의 공개 제목은 Google로 자동 번역합니다.
      </p>
      {invalid ? (
        <p role="alert">종료일이 시작일보다 빠릅니다.</p>
      ) : (
        <Feed
          key={params + ":" + revision}
          params={params}
          rows={rows}
          open={open}
        />
      )}
    </section>
  );
}
function Feed({
  params,
  rows,
  open,
}: Pick<Props, "rows" | "open"> & { params: string }) {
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
    api(
      "news?" + params + "&before=" + encodeURIComponent(before),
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
  const stocks = new Map(rows.map((s) => [s.symbol, s]));
  return (
    <>
      <VirtualFeed
        items={items}
        loadMore={
          !loading && !error && next && next !== before
            ? () => page(next)
            : undefined
        }
        render={(i) => {
          const stock = stocks.get(i.symbol);
          const time = publicationTime(i.stamp);
          return (
            <article className="newsCard" key={i.id} data-stars={i.stars}>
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
        <p role="status">뉴스를 불러오는 중입니다.</p>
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
