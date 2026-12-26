import { Analysis } from "./Analysis";
import { useState, useEffect } from "react";
import { api } from "./app";
type Entry = {
  copies?: number;
  id: number;
  symbol: string;
  kind: string;
  title: string;
  link: string;
  stamp: string | null;
  src: string;
  edited: boolean;
};
export function Events({ s }: { s: string }) {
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
  const [items, set] = useState<Entry[]>([]),
    [edit, change] = useState<Entry | null>(null),
    [picked, pick] = useState<Entry | null>(null);
  const load = () => api("events/" + s).then(set);
  useEffect(() => {
    load();
  }, [s]);
  return (
    <>
      <h3>이벤트 · 경쟁사 실적</h3>
      <button onClick={() => change(blank)}>+ 이벤트 등록</button>
      {edit && (
        <form
          key={edit.id}
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("events", edit);
              change(null);
              pick(null);
              load();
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
          <select
            value={edit.kind}
            onChange={(e) => change({ ...edit, kind: e.target.value })}
          >
            {[
              "실적 발표",
              "실적 기사",
              "SEC",
              "목표가 상향",
              "목표가 하향",
              "뉴스",
            ].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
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

      {!items.length && (
        <p>
          표시할 이벤트가 없습니다. 자동 수집 상태를 확인하거나 직접 등록하세요.
        </p>
      )}
      {items.map((i) => (
        <article key={i.id}>
          <small>
            {i.symbol} · {i.kind} · {i.src}
            {(i.copies ?? 0) > 1 ? " (동일 링크 통합)" : ""}
            {i.edited ? " (수정)" : ""} ·{" "}
            {i.stamp
              ? new Date(i.stamp).toLocaleString("ko-KR")
              : "시각 미확인"}
          </small>
          <div>{i.title}</div>
          <div className="row">
            {i.link && (
              <a href={i.link} target="_blank" rel="noreferrer">
                원문 ↗
              </a>
            )}
            <button onClick={() => change(i)}>수정</button>
            {i.stamp && <button onClick={() => pick(i)}>수익률</button>}
          </div>
          {picked?.id === i.id && <Analysis s={s} id={i.id} />}
        </article>
      ))}
    </>
  );
}
