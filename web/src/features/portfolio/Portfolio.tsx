import { Select } from "../../shared/ui/Controls";
import type { Daily, Rate, Movement } from "./types";
import { valueAccount } from "./currency";
import { Cash } from "./Cash";
import { usd, percent, type Value } from "./portfolioFormat";
import { Performance } from "./Performance";
import { useEffect, useState, useMemo } from "react";
import { api } from "../../shared/api";

type Position = {
  symbol: string;
  name: string;
  qty: number;
  cost: number;
  average: number;
  day: string | null;
  close: number | null;
  value: number | null;
  pnl: number | null;
  rate: number | null;
  weight: number | null;
};
type Stat = {
  scope: "period" | "symbol" | "total";
  label: string;
  profit: number;
  rate: number;
  trades: number;
  wins: number;
  losses: number;
  win_rate: number;
  avg_win: number | null;
  avg_loss: number | null;
  payoff: number | null;
  profit_factor: number | null;
};
type Report = {
  rates: Rate[];
  history: Daily[];
  cash: Movement[];
  positions: Position[];
  stats: Stat[];
  symbols: { symbol: string }[];
  today: string;
};
const ratio = (v: Value) => (v == null ? "—" : v.toFixed(2) + "배");
const tone = (v: Value) => (!v ? "" : v > 0 ? "up" : "down");

function Metric({
  name,
  text,
  value,
  hint,
}: {
  name: string;
  text: string;
  value?: Value;
  hint?: string;
}) {
  return (
    <div>
      <small>{name}</small>
      <b className={tone(value)}>{text}</b>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function Breakdown({
  stats,
  bySymbol,
  choose,
}: {
  stats: Stat[];
  bySymbol: boolean;
  choose: (s: string) => void;
}) {
  const max = Math.max(1, ...stats.map((s) => Math.abs(s.profit)));
  return (
    <div className="pfTable">
      <div className="pfRow pfHead">
        <span>{bySymbol ? "종목" : "기간"}</span>
        <span>실현 손익</span>
        <span>수익률</span>
        <span>승 / 패 / 무</span>
        <span>승률</span>
        <span>손익비</span>
        <span>수익 팩터</span>
      </div>
      {stats.map((s) => (
        <div className="pfRow" key={s.label}>
          {bySymbol ? (
            <button onClick={() => choose(s.label)}>{s.label}</button>
          ) : (
            <b>{s.label}</b>
          )}
          <span data-name="실현 손익" className={tone(s.profit)}>
            {usd(s.profit)}
            <svg width="100%" height="5" aria-hidden="true">
              <rect width="100%" height="5" fill="var(--line)" rx="2" />
              <rect
                x={
                  (s.profit < 0 ? 50 - (50 * Math.abs(s.profit)) / max : 50) +
                  "%"
                }
                width={(50 * Math.abs(s.profit)) / max + "%"}
                height="5"
                fill="currentColor"
              />
              <rect x="50%" width="1" height="5" fill="var(--secondary)" />
            </svg>
          </span>
          <span data-name="수익률" className={tone(s.rate)}>
            {percent(s.rate)}
          </span>
          <span data-name="승 / 패 / 무">
            {s.wins} / {s.losses} / {s.trades - s.wins - s.losses}
          </span>
          <span data-name="승률">{percent(s.win_rate)}</span>
          <span data-name="손익비">{ratio(s.payoff)}</span>
          <span data-name="수익 팩터">{ratio(s.profit_factor)}</span>
        </div>
      ))}
    </div>
  );
}

export function Portfolio({
  journal,
  active,
  open,
}: {
  journal: (s: string) => void;
  active: boolean;
  open: (s: string) => void;
}) {
  const [preferWon, chooseWon] = useState(
    () => localStorage.getItem("cuevest.currency") === "KRW",
  );
  const [data, set] = useState<Report>(),
    [symbol, select] = useState(""),
    [from, start] = useState(""),
    [to, end] = useState(""),
    [bucket, group] = useState("month"),
    [rev, update] = useState(0),
    [error, fail] = useState(false),
    [pending, wait] = useState(true);
  const invalid = !!(from && to && from > to);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const fetchData = () =>
      api(
        "portfolio?" +
          new URLSearchParams({
            from: invalid ? "" : from,
            to: invalid ? "" : to,
            s: symbol,
            bucket,
          }),
      )
        .then((v) => {
          if (live) {
            set(v);
            fail(false);
          }
        })
        .catch(() => live && fail(true))
        .finally(() => live && wait(false));
    wait(true);
    fetchData();
    const timer = setInterval(fetchData, 60000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [symbol, from, to, bucket, rev, active, invalid]);
  const holdings = data?.positions ?? [];
  const missing = holdings.filter((h) => h.value == null).length;
  const cost = holdings.reduce((sum, h) => sum + h.cost, 0);
  const total =
    missing || !holdings.length
      ? null
      : holdings.reduce((sum, h) => sum + h.value!, 0);
  const stockValue = missing ? null : (total ?? 0);
  const converted = useMemo(
    () => (data ? valueAccount(data, stockValue, preferWon) : null),
    [data, stockValue, preferWon],
  );
  const won = preferWon ? converted : null;
  const unavailable =
    !converted && !!data?.cash.some((e) => Number(e.krw) !== 0);
  const history =
    converted?.history ?? (unavailable ? [] : data?.history) ?? [];
  const pnl = total === null ? null : total - cost;
  const result = data?.stats.find((s) => s.scope === "total");
  const periods = data?.stats.filter((s) => s.scope === "period") ?? [];
  const stocks = (data?.stats.filter((s) => s.scope === "symbol") ?? []).sort(
    (a, b) => b.profit - a.profit,
  );
  const today = data?.today ?? "";
  function reset() {
    start("");
    end("");
    select("");
  }
  return (
    <div className="portfolio">
      <div className="row">
        <h1>포트폴리오</h1>
        <div
          role="group"
          aria-label="전체 자산 표시 통화"
          className="row pfRanges"
        >
          {["USD", "KRW"].map((code) => {
            const active = code === "KRW" ? !!won : !won;
            return (
              <button
                key={code}
                className={active ? "active" : ""}
                aria-pressed={active}
                disabled={code === "KRW" && !converted}
                onClick={() => {
                  chooseWon(code === "KRW");
                  localStorage.setItem("cuevest.currency", code);
                }}
              >
                {code === "KRW" ? "원화 KRW" : "달러 USD"}
              </button>
            );
          })}
        </div>
        <span className="spacer" />
        <button onClick={() => update(rev + 1)}>새로고침</button>
        <button className="active" onClick={() => journal("")}>
          매매 기록 열기
        </button>
      </div>
      {error && (
        <p role="alert">새 데이터를 불러오지 못했습니다. 새로고침해 주세요.</p>
      )}
      {!data && pending && <p>일지와 가격을 불러오는 중입니다.</p>}
      {data && (
        <>
          {!converted && (
            <p role="status">
              기록에 필요한 환율이 부족합니다. 원화 잔고가 있으면 합산 평가를
              보류합니다. 수집 상태에서 FRED를 확인하세요.
            </p>
          )}
          <Cash
            account={converted}
            unavailable={unavailable}
            won={won}
            entries={data.cash}
            today={today}
            stockValue={stockValue}
            history={history}
            reload={() => update((n) => n + 1)}
            journal={journal}
          />
          <section>
            <div className="row">
              <h2>보유 종목</h2>
              <em>{holdings.length}종목</em>
              <span className="spacer" />
              <small>USD · 최근 일봉 종가 · 현금 제외</small>
            </div>
            {holdings.length ? (
              <>
                <div className="pfMetrics">
                  <Metric name="주식 평가금액" text={usd(total)} />
                  <Metric name="매입금액" text={usd(cost)} />
                  <Metric name="평가손익" value={pnl} text={usd(pnl)} />
                  <Metric
                    name="평가수익률"
                    value={pnl}
                    text={percent(pnl == null ? null : (pnl * 100) / cost)}
                  />
                </div>
                {!!missing && (
                  <p>
                    종가가 없는 종목이 {missing}개 있어 전체
                    평가금액·손익·수익률과 비중은 계산하지 않았습니다.
                  </p>
                )}
                <div className="pfTable">
                  <div className="pfRow holdings pfHead">
                    <span>종목 / 보유 수량</span>
                    <span>평단가</span>
                    <span>현재가 / 기준일</span>
                    <span>평가금액</span>
                    <span>평가손익</span>
                    <span>수익률</span>
                    <span>보유 비중</span>
                  </div>
                  {holdings.map((h) => (
                    <div key={h.symbol} className="pfRow holdings">
                      <div>
                        <button onClick={() => open(h.symbol)}>
                          {h.symbol}
                        </button>
                        <small>
                          {h.qty.toLocaleString("en-US", {
                            maximumFractionDigits: 8,
                          })}
                          주
                        </small>
                        <small>{h.name}</small>
                      </div>
                      <span data-name="평단가">{usd(h.average)}</span>
                      <span data-name="현재가">
                        {usd(h.close)}
                        <small>{h.day || "시세 없음"}</small>
                      </span>
                      <span data-name="평가금액">{usd(h.value)}</span>
                      <span data-name="평가손익" className={tone(h.pnl)}>
                        {usd(h.pnl)}
                      </span>
                      <span data-name="수익률" className={tone(h.rate)}>
                        {percent(h.rate)}
                      </span>
                      <span data-name="보유 비중">
                        {percent(h.weight)}
                        {h.weight !== null && (
                          <progress
                            aria-label={h.symbol + " 보유 비중"}
                            value={h.weight}
                            max={100}
                          />
                        )}
                      </span>
                    </div>
                  ))}
                </div>
                <small>
                  종목별 가격 기준일을 확인하세요. 시세가 늦거나 거래가 정지된
                  종목에는 과거 종가가 표시될 수 있습니다.
                </small>
              </>
            ) : (
              <p>
                보유 중인 주식이 없습니다. 매매 복기에 매수를 기록하면 이곳에
                표시됩니다.
              </p>
            )}
          </section>
          <Performance won={!!won} history={history} />
          <section>
            <div className="row">
              <h2>실현 성과</h2>
              <small>USD · 미국 동부 매도일 기준 · 배당 및 비용 제외</small>
            </div>
            <div className="pfFilters row">
              <label>
                종목
                <Select value={symbol} onChange={(e) => select(e.target.value)}>
                  <option value="">전체 종목</option>
                  {data.symbols.map((x) => (
                    <option key={x.symbol}>{x.symbol}</option>
                  ))}
                </Select>
              </label>
              <label>
                시작일
                <input
                  type="date"
                  value={from}
                  onChange={(e) => start(e.target.value)}
                />
              </label>
              <label>
                종료일
                <input
                  type="date"
                  value={to}
                  onChange={(e) => end(e.target.value)}
                />
              </label>
              <button
                onClick={() => {
                  start(today.slice(0, 7) + "-01");
                  end(today);
                }}
              >
                이번 달
              </button>
              <button
                onClick={() => {
                  start(today.slice(0, 4) + "-01-01");
                  end(today);
                }}
              >
                올해
              </button>
              <button onClick={reset}>초기화</button>
            </div>
            {invalid ? (
              <p role="alert">시작일이 종료일보다 늦습니다.</p>
            ) : pending ? (
              <p>성과를 계산하고 있습니다.</p>
            ) : error ? null : !result ? (
              <p>
                이 기간에 매도한 기록이 없습니다. 미실현 손익은 보유 종목에서
                확인하세요.
              </p>
            ) : (
              <>
                <div className="pfMetrics">
                  <Metric
                    name="실현 손익"
                    value={result.profit}
                    text={usd(result.profit)}
                    hint={"매도 원가 대비 " + percent(result.rate)}
                  />
                  <Metric
                    name={"승률 · " + result.trades + "건"}
                    text={percent(result.win_rate)}
                    hint={
                      result.wins +
                      "승 " +
                      result.losses +
                      "패 " +
                      (result.trades - result.wins - result.losses) +
                      "무"
                    }
                  />
                  <Metric
                    name="손익비"
                    text={ratio(result.payoff)}
                    hint={"평균 이익 " + usd(result.avg_win)}
                  />
                  <Metric
                    name="수익 팩터"
                    text={ratio(result.profit_factor)}
                    hint={"평균 손실 " + usd(result.avg_loss)}
                  />
                </div>
                <div className="row">
                  <h3>기간별 성과</h3>
                  <span className="spacer" />
                  <Select
                    aria-label="집계 단위"
                    value={bucket}
                    onChange={(e) => group(e.target.value)}
                  >
                    <option value="day">일별</option>
                    <option value="month">월별</option>
                    <option value="year">연도별</option>
                  </Select>
                </div>
                <Breakdown stats={periods} bySymbol={false} choose={select} />
                <div className="row">
                  <h3>종목별 성과</h3>
                  <small>티커를 누르면 해당 종목의 일지가 열립니다.</small>
                </div>
                <Breakdown stats={stocks} bySymbol choose={journal} />
              </>
            )}
            <details>
              <summary>계산 기준과 한계</summary>
              <p>
                각 기간 안에서 같은 일지의 분할 매도를 합쳐 한 건으로 봅니다.
                여러 달에 걸쳐 매도한 일지는 월별로 각각 한 건, 전체 기간에서는
                한 건입니다. 승률은 이익 건수 ÷ 전체 건수이며 본전도 분모에
                포함합니다.
              </p>
              <p>
                손익비는 평균 이익 ÷ 평균 손실의 절댓값, 수익 팩터는 총이익 ÷
                총손실의 절댓값입니다. 계산할 수 없는 값은 —로 표시합니다.
                막대는 중앙 기준 왼쪽이 손실, 오른쪽이 이익입니다.
              </p>
              <p>
                실현 수익률은 실현 손익 ÷ 매도분의 이동평균 매입 원가입니다.
                보유 비중은 종목 평가금액 ÷ 총 주식 평가금액입니다.
                수수료·세금·환율·배당과 일지의 주식 분할은 자동 반영하지
                않습니다.
              </p>
            </details>
          </section>
        </>
      )}
    </div>
  );
}
