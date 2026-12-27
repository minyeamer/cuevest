import { Select } from "../../shared/ui/Controls";
import { useState, useEffect } from "react";
import { api } from "../../shared/api";
import type { Story } from "../../shared/news/story";
import type { Bar } from "../../shared/market";
import { fmt } from "../../shared/format";
import { Headline } from "../../shared/news/Headline";
import { Analysis } from "./Analysis";
import { Chart } from "../../shared/chart/Chart";
import type { Entry } from "./Events";
import {
  DayCard,
  groupDates,
  type Annotations,
} from "../../shared/chart/Markers";
const eastern = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/New_York",
});
export type ChartLinks = { version: string; openNote: (id: number) => void };
export function History({
  version,
  openNote,
  symbol,
  bars,
  items,
  anchor,
  latest,
  article,
}: {
  latest?: string;
  anchor: string;
  article?: Story;
  symbol: string;
  bars: Bar[];
  items: Entry[];
} & ChartLinks) {
  const [day, choose] = useState(anchor),
    [id, inspect] = useState(0);
  const [data, setData] = useState<Annotations>({ trades: [], dates: [] }),
    [peers, include] = useState(true),
    [showNews, newsToggle] = useState(true),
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
  const coverage = data.coverage?.[0];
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
        <Select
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
        </Select>
        <label className="agendaToggle">
          <input
            type="checkbox"
            checked={peers}
            onChange={(e) => include(e.target.checked)}
          />
          경쟁사 실적·일정
        </label>
        <label className="agendaToggle">
          <input
            type="checkbox"
            checked={showNews}
            onChange={(e) => newsToggle(e.target.checked)}
          />
          주요 뉴스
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
  const news = new Map<string, string>();
  const pending: Entry[] = [];
  for (const item of items) {
    if ((item.competitor && !peers) || (item.stars && !showNews)) continue;
    if (!item.stamp) continue;
    let date = eastern.format(new Date(item.stamp));
    if (item.stars === 3) {
      if (date < bars[0].day) continue;
      if (date > last) {
        if (date > (latest ?? last)) pending.push(item);
        continue;
      }
      if (!observed.has(date)) date = bars.find((b) => b.day > date)!.day;
      if (!news.has(date)) news.set(date, item.title);
    }
    if (!markers.has(date)) markers.set(date, []);
    markers.get(date)!.push(item);
  }
  if (article && anchor) {
    // The selected story can be outside the latest 200 or below the default rating.
    const existing = (markers.get(anchor) ?? []).filter(
      (i) => i.id !== article.id && i.title !== article.title,
    );
    markers.set(anchor, [
      { ...article, symbol, src: "Finnhub", kind: "선택한 뉴스" },
      ...existing,
    ]);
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
  const dates = bars.filter((b) => markers.has(b.day) || dots.has(b.day));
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
          news={news}
          selectDay={jump}
          anchor={anchor}
        />
        <div className="plotKey">
          <b className="up">▲ 매수</b>
          <b className="down">▼ 매도</b>
          <b className="scheduleSquare">■ 기업 일정</b>
          {peers && <b className="down">◆ 경쟁사 실적·일정</b>}
          {showNews && <b className="newsStar">★ 주요 뉴스</b>}
          <b>● 기타 이벤트</b>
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
          <Select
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
                {[
                  dots.get(b.day)?.trades.some((t) => t.buying) && "▲ 매수",
                  dots.get(b.day)?.trades.some((t) => !t.buying) && "▼ 매도",
                  dots.get(b.day)?.dates.some((d) => !d.peer) && "기업 일정",
                  ...new Set(
                    dots
                      .get(b.day)
                      ?.dates.filter((d) => d.peer)
                      .map((d) => "◆ " + d.symbol),
                  ),
                  news.has(b.day) && "★ 주요 뉴스",
                  markers.get(b.day)?.some((m) => !m.stars) && "● 기타 이벤트",
                ]
                  .filter(Boolean)
                  .join(" · ") || "이벤트"}
              </option>
            ))}
          </Select>
        </div>
        <small>
          미 동부 기준 · 겹치는 표시는 범례 왼쪽부터 우선합니다. 날짜를 선택하면
          같은 날의 내역을 모두 볼 수 있습니다. 휴장일 주요 뉴스는 다음 일봉에
          표시합니다.
        </small>
        {showNews && coverage && (
          <p className="scoreHelp">
            {coverage.first
              ? `뉴스 보유 기간 ${coverage.first} ~ ${coverage.last} · 현재 차트 내 주요 뉴스 ${news.size}일`
              : "아직 수집된 뉴스가 없습니다."}
          </p>
        )}
      </div>
      {article && anchor && (
        <div className="storyReturns">
          <div className="row">
            <b>기사 이후 수익률</b>
            {selected !== anchor && (
              <button onClick={() => select(anchor)}>
                기사 날짜로 · {anchor}
              </button>
            )}
          </div>
          <Analysis s={symbol} id={article.id} />
        </div>
      )}
      {extra}
      {pending.length > 0 && (
        <details>
          <summary className="newsStar">
            ★ 마지막 일봉 이후 주요 뉴스 {pending.length}건
          </summary>
          {pending.map((m) => (
            <article key={m.id}>
              {eastern.format(new Date(m.stamp!))} <Headline item={m} />
              {m.link && (
                <a href={m.link} target="_blank" rel="noreferrer">
                  원문 ↗
                </a>
              )}
            </article>
          ))}
        </details>
      )}
      {matches.length > 0 && (
        <div className="eventMatches">
          {matches.map((m) => (
            <button
              key={m.id}
              aria-pressed={id === m.id}
              onClick={() => inspect(id === m.id ? 0 : m.id)}
            >
              <b>
                {m.stars ? "★".repeat(m.stars) + " " : ""}
                {m.symbol} · {m.kind} · 상세·수익률
              </b>
              <br />
              {m.title}
            </button>
          ))}
        </div>
      )}
      {active && (
        <article>
          {active.stamp && new Date(active.stamp).toLocaleString("ko-KR")} ·{" "}
          {active.reason || active.kind}
          <Headline item={active} key={active.id} />
          {active.link && (
            <a href={active.link} target="_blank" rel="noreferrer">
              원문 ↗
            </a>
          )}
          {article?.id !== active.id && (
            <Analysis key={active.id} s={symbol} id={active.id} />
          )}
        </article>
      )}
    </>
  );
}
