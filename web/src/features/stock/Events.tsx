import { useResource, type DetailSync } from "./useDetail";
import { Select } from "../../shared/ui/Controls";
import { Headline } from "../../shared/news/Headline";
import { Analysis } from "./Analysis";
import { useState, useEffect, useRef } from "react";
import { api } from "../../shared/api";
export type Entry = {
  target?: { broker: string; before: number; after: number };
  copies?: number;
  stars?: 1 | 2 | 3;
  reason?: string;
  competitor?: boolean;
  id: number;
  symbol: string;
  kind: string;
  title: string;
  link: string;
  stamp: string | null;
  src: string;
  edited: boolean;
};
export function Events({
  s,
  sync,
  chart,
  children,
}: {
  s: string;
  sync: DetailSync;
  chart: (items: Entry[]) => React.ReactNode;
  children: React.ReactNode;
}) {
  const blank: Entry = {
    id: 0,
    symbol: s,
    kind: "실적 발표",
    title: "",
    link: "",
    stamp: null,
    src: "",
    edited: false,
  };
  const [edit, change] = useState<Entry | null>(null),
    [picked, pick] = useState<Entry | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const editing = edit?.id;
  useEffect(() => {
    if (editing !== undefined)
      form.current?.scrollIntoView({ block: "center" });
  }, [editing]);

  const [type, filter] = useState("");
  const [minimum, threshold] = useState(2);
  const [limit, more] = useState(12);
  const path = "events/" + s + "?type=";
  const major = useResource<Entry[]>(sync, "news", path + "highlights");
  const list = useResource<Entry[]>(
    sync,
    type === "news" ? "news" : type === "peers" ? "competitors" : "events",
    type === "highlights" ? "" : path + type,
  );
  const current = type === "highlights" ? major : list;
  const { data: items = [], error } = current;
  const loading = !current.data && !error;
  const { data: highlights = [], error: chartError } = major;
  const visible = items.filter((i) => !i.stars || i.stars >= minimum);
  const hidden = items.length - visible.length;
  return (
    <>
      {chart([...highlights, ...items.filter((i) => !i.stars)])}
      {chartError && (
        <small role="alert">
          차트의 주요 뉴스를 갱신하지 못했습니다.{" "}
          <button onClick={sync.refresh}>다시 시도</button>
        </small>
      )}
      {children}
      <section className="coverage">
        <div className="coverageHeading">
          <h3>뉴스와 기업 이벤트</h3>
          <button onClick={() => change(blank)}>+ 이벤트 등록</button>
        </div>
        <div className="row">
          <Select
            aria-label="이벤트 유형 필터"
            value={type}
            onChange={(e) => {
              const next = e.target.value;
              filter(next);
              threshold(next === "" || next === "news" ? 2 : 1);
              more(12);
              pick(null);
            }}
          >
            <option value="">전체 이벤트</option>
            <option value="news">자사 관련 뉴스</option>
            <option value="highlights">★★★ 주요 뉴스</option>
            <option value="earnings">자사 실적</option>
            <option value="peers">경쟁사 실적</option>
            <option value="sec">자사 SEC 공시</option>
            <option value="targets">목표가 변경</option>
            <option value="manual">직접 등록·수정</option>
          </Select>
          {(!type || type === "news") && (
            <Select
              aria-label="뉴스 관련성"
              value={minimum}
              onChange={(e) => {
                threshold(+e.target.value);
                more(12);
              }}
            >
              <option value="2">★★ 이상</option>
              <option value="3">★★★만</option>
              <option value="1">전체 별점</option>
            </Select>
          )}
          <small>
            {type === "highlights"
              ? "전체 기간"
              : "최근 " + items.length + "건 중"}{" "}
            {visible.length}건 표시
          </small>
          {hidden > 0 && (
            <button onClick={() => threshold(1)}>
              숨긴 뉴스 {hidden}건 포함
            </button>
          )}
        </div>
        <p className="scoreHelp">
          제목 기준 · ★★★ 기업명과 주요 이슈 · ★★ 직접 언급·비교 · ★ 기업명
          미확인
          <br />
          별점은 기사 관련성 추정치이며 주가 영향이나 방향을 예측하지 않습니다.
        </p>
        {type === "targets" && (
          <p>
            ‘기사’ 표시는 제목이 밝힌 방향입니다. 기존 목표가와 변경 폭은
            원문에서 확인하세요.
          </p>
        )}
        {edit && (
          <form
            ref={form}
            key={edit.id}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api("events", edit);
                change(null);
                pick(null);
                filter("manual");
                threshold(1);
                more(12);
                sync.refresh();
              } catch {
                alert("등록된 종목과 링크를 확인하세요.");
              }
            }}
          >
            <input
              aria-label="티커"
              value={edit.symbol}
              onChange={(e) =>
                change({ ...edit, symbol: e.target.value.toUpperCase() })
              }
              required
            />
            <Select
              value={edit.kind}
              onChange={(e) => change({ ...edit, kind: e.target.value })}
            >
              {[
                "일정",
                "실적 발표",
                "실적 기사",
                "SEC",
                "목표가 상향",
                "목표가 하향",
                "목표가 상향 기사",
                "목표가 하향 기사",
                "뉴스",
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </Select>
            <input
              placeholder="제목 또는 내용"
              value={edit.title}
              onChange={(e) => change({ ...edit, title: e.target.value })}
              required
            />
            <label>
              발표 시각 (내 컴퓨터 기준){" "}
              <input
                type="datetime-local"
                defaultValue={
                  edit.stamp
                    ? new Date(
                        Date.parse(edit.stamp) -
                          new Date(edit.stamp).getTimezoneOffset() * 60000,
                      )
                        .toISOString()
                        .slice(0, 16)
                    : ""
                }
                onChange={(e) =>
                  change({
                    ...edit,
                    stamp: e.target.value
                      ? new Date(e.target.value).toISOString()
                      : null,
                  })
                }
              />
            </label>
            <input
              type="url"
              placeholder="원문 URL"
              value={edit.link}
              onChange={(e) => change({ ...edit, link: e.target.value })}
            />
            <button className="active">저장</button>
            <button type="button" onClick={() => change(null)}>
              취소
            </button>
          </form>
        )}

        {loading ? (
          <p>이벤트를 불러오는 중입니다.</p>
        ) : error ? (
          <p>
            이벤트를 갱신하지 못했습니다.{" "}
            <button onClick={sync.refresh}>다시 시도</button>
          </p>
        ) : (
          !visible.length && (
            <p>
              {hidden
                ? "별점 조건을 낮추면 다른 뉴스가 표시됩니다."
                : "이 기간에 표시할 이벤트가 없습니다."}
            </p>
          )
        )}
        {visible.slice(0, limit).map((i) => (
          <article key={i.id} className="newsCard" data-stars={i.stars}>
            <div className="newsMeta">
              {i.stars && (
                <span className="newsScore" aria-label={i.stars + "점"}>
                  {"★".repeat(i.stars)}
                  {"☆".repeat(3 - i.stars)}
                </span>
              )}
              <b>
                {i.symbol} · {i.competitor ? "경쟁사 " : ""}
                {i.kind}
              </b>
              <small>
                {i.src !== i.kind && i.src}
                {i.edited ? " (수정)" : ""}
                {(i.copies ?? 0) > 1 ? " · 동일 링크 통합" : ""}
              </small>
              <time>
                {i.stamp
                  ? new Date(i.stamp).toLocaleString("ko-KR", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                  : "시각 미확인"}
              </time>
            </div>
            <Headline item={i} />
            {i.reason && (
              <small className="scoreReason">판단 근거 · {i.reason}</small>
            )}
            {i.target && (
              <p>
                <b>{i.target.broker}</b> · ${i.target.before} → $
                {i.target.after} (
                {(100 * (i.target.after / i.target.before - 1)).toFixed(2)}%)
              </p>
            )}
            <div className="row newsActions">
              {i.link && (
                <a href={i.link} target="_blank" rel="noreferrer">
                  원문 ↗
                </a>
              )}
              <button onClick={() => change(i)}>수정</button>
              {i.stamp && (
                <button onClick={() => pick(picked?.id === i.id ? null : i)}>
                  {picked?.id === i.id ? "접기" : "수익률"}
                </button>
              )}
            </div>
            {picked?.id === i.id && <Analysis s={s} id={i.id} />}
          </article>
        ))}
        {visible.length > limit && (
          <button className="moreNews" onClick={() => more(limit + 12)}>
            다음 {Math.min(12, visible.length - limit)}건 보기 ·{" "}
            {visible.length - limit}건 남음
          </button>
        )}
      </section>
    </>
  );
}
