import { CloseButton } from "../../shared/ui/Controls";
import { useState, useEffect } from "react";
import { api } from "../../shared/api";
import { fmt } from "../../shared/format";

type Item = {
  day: string;
  title: string;
  symbol: string;
  slot: string;
  source: string;
  actual: number | null;
  estimate: number | null;
};
type Data = { sync: { status: string; updated: string }[]; days: Item[] };
function brief(title: string) {
  if (title.startsWith("Gross Domestic Product")) return "GDP";
  if (title.startsWith("Personal Income")) return "개인소득·소비";
  if (title.includes("International Trade")) return "무역수지";
  if (title.includes("Corporate Profits")) return "기업이익";
  if (title.includes("State")) return "지역 경제";
  if (title.includes("International")) return "국제 거래";
  return "경제 지표";
}
import { GroupSelect, type Watch } from "./Watchlists";
export function Calendar({
  lists,
  initialGroup,
  symbol,
  economic,
  close,
  page = false,
  open,
}: {
  lists: Watch[];
  initialGroup: number;
  symbol: string;
  economic: boolean;
  close?: () => void;
  page?: boolean;
  open: (s: string) => void;
}) {
  const [group, select] = useState(initialGroup);
  const watch = economic ? undefined : lists.find((g) => g.id === group);
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/New_York",
  }).format(new Date());
  const [month, change] = useState(today.slice(0, 7)),
    [day, pick] = useState(""),
    [v, set] = useState<Data>(),
    [error, fail] = useState(false),
    [retry, reload] = useState(0),
    [only, earnings] = useState(false);
  const first = new Date(month + "-01T00:00:00Z");
  function move(delta: number) {
    first.setUTCMonth(first.getUTCMonth() + delta);
    change(first.toISOString().slice(0, 7));
    pick("");
  }
  useEffect(() => {
    let live = true;
    set(undefined);
    fail(false);
    api(
      "agenda?month=" +
        month +
        "&type=" +
        (economic ? "economy" : "earnings") +
        "&s=" +
        encodeURIComponent(symbol),
    )
      .then((x) => live && set(x))
      .catch(() => live && fail(true));
    return () => {
      live = false;
    };
  }, [month, retry]);
  const items =
    v?.days.filter(
      (i) =>
        (!only || i.source !== "SEC") &&
        (!watch || watch.symbols.includes(i.symbol)),
    ) ?? [];
  const count = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const details = items.filter((i) => !day || day === i.day);
  const sync = v?.sync[0];
  return (
    <div
      className={page ? "featurePage" : "mask workspace"}
      onClick={(e) => {
        if (!page && e.target === e.currentTarget) close?.();
      }}
    >
      <div
        className="sheet"
        role={page ? "region" : "dialog"}
        aria-label="일정 캘린더"
      >
        <div className="row">
          <h2>
            {economic
              ? "미국 경제 캘린더"
              : symbol
                ? symbol + " · 경쟁사 일정"
                : "기업 일정"}
          </h2>
          <span className="spacer" />
          {!page && <CloseButton onClick={close} />}
        </div>
        <div className="row">
          <small>
            미국 동부 시간 · {economic ? "BEA" : "Finnhub · SEC · 직접 입력"}
            {" · "}
            {sync
              ? sync.status + " " + new Date(sync.updated).toLocaleDateString()
              : "수집 대기"}
          </small>
          {!economic && (
            <GroupSelect
              lists={lists}
              id={group}
              onChange={(id) => {
                select(id);
                pick("");
              }}
            />
          )}
          {!economic && (
            <label className="agendaToggle">
              <input
                type="checkbox"
                checked={only}
                onChange={(e) => earnings(e.target.checked)}
              />{" "}
              SEC 공시 숨기기
            </label>
          )}
        </div>
        <div className="row noteTools">
          <button aria-label="이전 달" onClick={() => move(-1)}>
            ‹
          </button>
          <b>{month}</b>
          <button aria-label="다음 달" onClick={() => move(1)}>
            ›
          </button>
          <button
            onClick={() => {
              change(today.slice(0, 7));
              pick("");
            }}
          >
            이번 달
          </button>
          <span className="spacer" />
          <button onClick={() => reload(retry + 1)}>새로고침</button>
        </div>
        <div className="month">
          {[..."일월화수목금토"].map((w) => (
            <small key={w}>{w}</small>
          ))}
          {Array.from({ length: first.getUTCDay() }, (_, i) => (
            <span key={"blank" + i} />
          ))}
          {Array.from({ length: count }, (_, i) => {
            const date = month + "-" + String(i + 1).padStart(2, "0"),
              group = items.filter((t) => t.day === date);
            return (
              <button
                key={date}
                aria-label={date + " " + group.length + "건"}
                aria-pressed={day === date}
                className={date === today ? "today" : ""}
                onClick={() => pick(day === date ? "" : date)}
              >
                <span>{i + 1}</span>
                {group.length > 0 && (
                  <>
                    <b>
                      {economic ? brief(group[0].title) : group[0].symbol}
                      {group.length > 1 ? " +" + (group.length - 1) : ""}
                    </b>
                    <em>{group.length}</em>
                  </>
                )}
              </button>
            );
          })}
        </div>
        <div className="row">
          <h3>
            {day || "월간 일정"} · {details.length}건
          </h3>
          {day && <button onClick={() => pick("")}>월 전체</button>}
        </div>
        {economic ? (
          <p>
            <a
              target="_blank"
              rel="noreferrer"
              href="https://www.bea.gov/news/schedule"
            >
              미국 경제분석국 발표 일정 ↗
            </a>{" "}
            · 지표 발표 시각과 주제를 표시합니다.
          </p>
        ) : (
          <p>
            실적 예정일은 바뀔 수 있습니다. SEC 실적 관련 공시는 접수
            시각입니다. 직접 등록은 종목 상세의 이벤트 등록에서 ‘일정’을
            선택하세요.
          </p>
        )}
        {error ? (
          <p role="alert">일정을 불러오지 못했습니다.</p>
        ) : !v ? (
          <p>불러오는 중…</p>
        ) : !details.length ? (
          <p>표시할 일정이 없습니다.</p>
        ) : (
          details.map((e, i) => (
            <article key={i} className="release">
              <div>
                <small>
                  {e.day} · {e.slot}
                </small>
                <br />
                {economic ? (
                  <b>{brief(e.title)}</b>
                ) : (
                  <button onClick={() => open(e.symbol)}>{e.symbol}</button>
                )}
              </div>
              <div>
                <b>{e.title}</b>
                <br />
                <small>
                  {e.source}
                  {e.source === "Finnhub Calendar" && (
                    <>
                      {" "}
                      · 주당순이익 예상 {fmt(e.estimate)} / 실제 {fmt(e.actual)}
                    </>
                  )}
                </small>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
