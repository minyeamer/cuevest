import { useState, useEffect } from "react";
import { api } from "../../shared/api";
import { sectorLabel } from "../../shared/labels";
import type { Stock } from "../../shared/market";
import { Headline } from "../../shared/news/Headline";

type Story = {
  id: number;
  title: string;
  link: string;
  stamp: string;
  edited: boolean;
  stars: number;
  symbol: string;
  reason: string;
  related: string[];
};
type Props = {
  rows: Stock[];
  group: number;
  open: (s: string) => void;
  groups: React.ReactNode;
};
export function News({ rows, group, open, groups }: Props) {
  const [sector, choose] = useState("");
  const [stars, rate] = useState("3");
  const [revision, refresh] = useState(0);
  const sectors = [...new Set(rows.map((s) => s.sector || "-"))].sort();
  const params = new URLSearchParams({
    sector,
    stars,
    group: String(group),
  }).toString();
  return (
    <section className="newsRoom">
      <div className="coverageHeading">
        <h1>기업 뉴스</h1>
        <button onClick={() => refresh((n) => n + 1)}>새로고침</button>
      </div>
      <div className="row feedFilters">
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
      <p className="scoreHelp">
        최신순 · 제목 기준 기업 관련성 · 화면에 보이는 Finnhub 공개 제목만
        Google로 자동 번역합니다.
      </p>
      <Feed
        key={params + ":" + revision}
        params={params}
        rows={rows}
        open={open}
      />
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
    wait(true);
    fail(false);
    api("news?" + params + "&before=" + encodeURIComponent(before))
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
    };
  }, [params, before, retry]);
  const stocks = new Map(rows.map((s) => [s.symbol, s]));
  return (
    <>
      <div className="feedGrid">
        {items.map((i) => {
          const stock = stocks.get(i.symbol);
          return (
            <article className="newsCard" key={i.id} data-stars={i.stars}>
              <div className="newsMeta">
                <span className="newsScore">
                  {"★".repeat(i.stars)}
                  {"☆".repeat(3 - i.stars)}
                </span>
                <b>{sectorLabel(stock?.sector || "")}</b>
                <time dateTime={i.stamp}>
                  {new Date(i.stamp).toLocaleString("ko-KR", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
              </div>
              <div className="newsIssuer">
                <button onClick={() => open(i.symbol)}>{i.symbol}</button>
                {stock?.name}
              </div>
              <Headline item={{ ...i, src: "Finnhub" }} />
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
                      <button key={s} onClick={() => open(s)}>
                        {s}
                      </button>
                    ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
      {loading ? (
        <p role="status">뉴스를 불러오는 중입니다.</p>
      ) : error ? (
        <p role="alert">
          뉴스를 불러오지 못했습니다.{" "}
          <button onClick={() => again((n) => n + 1)}>다시 시도</button>
        </p>
      ) : !items.length ? (
        <p>조건에 맞는 기사가 없습니다. 섹터·그룹 또는 별점을 변경해 보세요.</p>
      ) : (
        next && (
          <button className="moreNews" onClick={() => page(next)}>
            이전 뉴스 더 보기
          </button>
        )
      )}
    </>
  );
}
