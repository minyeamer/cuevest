import type { Daily } from "./types";
import { useState } from "react";
import { usd, percent, krw, quote } from "./portfolioFormat";

type Line = { label: string; color: string; points: (number | null)[] };
const ranges = ["1개월", "3개월", "6개월", "올해", "1년", "전체"];
function boundary(day: string, range: string) {
  if (range === "전체") return "";
  if (range === "올해") return day.slice(0, 4) + "-01-01";
  const d = new Date(day + "T00:00:00Z");
  const n = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() - (range === "1년" ? 12 : parseInt(range)), 1);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
  d.setUTCDate(Math.min(n, last.getUTCDate()));
  return d.toISOString().slice(0, 10);
}
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});
function Plot({
  lines,
  at,
  choose,
  money = "",
}: {
  lines: Line[];
  at: number;
  choose: (v: number) => void;
  money?: string;
}) {
  const n = lines[0].points.length;
  const lo = Math.min(
    ...lines.map((l) => Math.min(...l.points.map((v) => v ?? Infinity))),
    money ? Infinity : 0,
  );
  const hi = Math.max(
    ...lines.map((l) => Math.max(...l.points.map((v) => v ?? -Infinity))),
    money ? -Infinity : 0,
  );
  const pad = hi === lo ? Math.max(1, hi * 0.03) : (hi - lo) * 0.08;
  const min = money && lo >= 0 ? Math.max(lo - pad, 0) : lo - pad,
    max = hi + pad;
  const x = (i: number) => (n === 1 ? 500 : (i * 1000) / (n - 1));
  const y = (v: number) => (200 * (max - v)) / (max - min);
  return (
    <div
      className="pfPlot"
      onPointerMove={(e) => {
        if (e.pointerType === "mouse" || e.buttons)
          choose(
            Math.round(
              Math.min(
                1,
                Math.max(
                  0,
                  (e.clientX - e.currentTarget.getBoundingClientRect().left) /
                    e.currentTarget.clientWidth,
                ),
              ) *
                (n - 1),
            ),
          );
      }}
      onPointerDown={(e) =>
        choose(
          Math.round(
            ((e.clientX - e.currentTarget.getBoundingClientRect().left) /
              e.currentTarget.clientWidth) *
              (n - 1),
          ),
        )
      }
    >
      {[0, 1, 2, 3, 4].map((i) => {
        const tick = max - ((max - min) * i) / 4;
        return (
          <div key={i} className={"tick t" + i}>
            <small>
              {money ? money + compact.format(tick) : tick.toFixed(2) + "%"}
            </small>
          </div>
        );
      })}
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 1000 200"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {!money && (
          <path
            d={"M0 " + y(0) + "h1000"}
            stroke="var(--secondary)"
            strokeDasharray="4 5"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {lines.map((line, j) => (
          <path
            key={line.label}
            d={line.points
              .map((v, i) =>
                v == null
                  ? ""
                  : (line.points[i - 1] == null ? "M" : "L") +
                    x(i).toFixed(2) +
                    " " +
                    y(v).toFixed(2),
              )
              .join(" ")}
            fill="none"
            stroke={line.color}
            strokeWidth={j ? 1.8 : 2.6}
            strokeLinejoin="round"
            strokeDasharray={j === 2 ? "6 3" : undefined}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path
          d={"M" + x(at) + " 0v200"}
          stroke="var(--secondary)"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {lines.map((l) =>
        l.points[at] == null ? null : (
          <svg key={l.label} width="100%" height="100%" aria-hidden="true">
            <circle
              cx={x(at) / 10 + "%"}
              cy={y(l.points[at]!) / 2 + "%"}
              r="4"
              fill={l.color}
              stroke="var(--surface)"
              strokeWidth="1.5"
            />
          </svg>
        ),
      )}
    </div>
  );
}
function calculate(history: Daily[], range: string) {
  const start = boundary(history.at(-1)?.day ?? "2000-01-01", range);
  const first = history.findIndex((d) => d.day >= start && d.value != null);
  const rows = first < 0 ? [] : history.slice(first);
  let growth = 1;
  const invalid = rows.some(
    (r, i) =>
      r.negative ||
      r.cash < 0 ||
      (i > 0 && r.value != null && r.factor == null),
  );
  const mine: Line = {
    label: "내 포트폴리오",
    color: "var(--accent)",
    points: rows.map((d, i) => {
      if (d.value == null || invalid) return null;
      if (i) growth *= d.factor!;
      return (growth - 1) * 100;
    }),
  };
  const bench = (
    key: "sp500" | "nasdaq100",
    label: string,
    color: string,
  ): Line => {
    const base = rows[0]?.[key];
    return {
      label,
      color,
      points: rows.map((r) =>
        base && r[key] != null ? (r[key] / base - 1) * 100 : null,
      ),
    };
  };
  const lines = [
    mine,
    bench("sp500", "S&P 500", "var(--down)"),
    bench("nasdaq100", "Nasdaq-100", "var(--trend)"),
  ];
  const value: Line = {
    label: "평가금액",
    color: "var(--accent)",
    points: rows.map((r) => r.value),
  };
  return { start, rows, invalid, mine, lines, value };
}
let lastRange = "1년";
const series = new WeakMap<
  Daily[],
  ReturnType<typeof calculate> & { range: string }
>();
function chartSeries(history: Daily[], range: string) {
  const hit = series.get(history);
  if (hit?.range === range) return hit;
  const next = { range, ...calculate(history, range) };
  series.set(history, next);
  return next;
}
export function Performance({
  history,
  won,
}: {
  history: Daily[];
  won: boolean;
}) {
  const format = won ? krw : usd;
  const [range, setRange] = useState(lastRange),
    [date, setDate] = useState("");
  const { start, rows, invalid, mine, lines, value } = chartSeries(
    history,
    range,
  );
  const last = rows.length - 1;
  const index = rows.findIndex((d) => d.day === date);
  const at = index < 0 ? last : index;
  const choose = (i: number) => setDate(rows[i]?.day ?? "");
  return (
    <section className="performance">
      <div className="row">
        <h2>전체 자산 추이</h2>
        <small>{won ? "KRW · 지수도 원화 환산" : "USD"}</small>
        <span className="spacer" />
        <div className="row pfRanges">
          {ranges.map((r) => (
            <button
              key={r}
              aria-pressed={range === r}
              className={range === r ? "active" : ""}
              onClick={() => {
                lastRange = r;
                setRange(r);
                setDate("");
              }}
            >
              {r}
            </button>
          ))}
        </div>
      </div>
      {!rows.length ? (
        <p>
          {history.length
            ? "이 기간에 보유 종목의 종가가 부족합니다."
            : "매매 기록과 일봉이 모이면 평가금액과 지수 대비 성과를 표시합니다."}
        </p>
      ) : (
        <>
          <div className="row">
            <h3>누적 수익률</h3>
            <span className="spacer" />
            <b>{rows[at].day}</b>
            <button disabled={at === last} onClick={() => choose(last)}>
              최신일
            </button>
          </div>
          {invalid ? (
            <p>
              잔고와 입출금 내역을 확인해 주세요. 이 기간의 누적 수익률을 계산할
              수 없습니다.
            </p>
          ) : (
            <>
              <div className="pfMetrics">
                {lines.map((l, j) => {
                  let k = at;
                  while (
                    k >= 0 &&
                    (mine.points[k] == null || l.points[k] == null)
                  )
                    k--;
                  const diff = k < 0 ? null : mine.points[k]! - l.points[k]!;
                  return (
                    <div key={l.label}>
                      <strong>
                        <svg width="14" height="12">
                          <path
                            d="M0 6H14"
                            stroke={l.color}
                            strokeWidth="3"
                            strokeDasharray={j === 2 ? "5 2" : undefined}
                          />
                        </svg>{" "}
                        {l.label}
                      </strong>
                      <b>{percent(l.points[j ? k : at])}</b>
                      <small>
                        {!j
                          ? rows[0].day + " 기준"
                          : diff == null
                            ? "시작일 지수 없음"
                            : "내 성과 " +
                              (diff > 0 ? "+" : "") +
                              diff.toFixed(2) +
                              "%p"}
                      </small>
                      {!!j && k >= 0 && k !== at && (
                        <small>{rows[k].day} 기준</small>
                      )}
                    </div>
                  );
                })}
              </div>
              <Plot lines={lines} at={at} choose={choose} />
            </>
          )}
          <div className="row">
            <h3>총 자산</h3>
            <span className="spacer" />
            <small>{rows[at].day}</small>
            <b>{format(rows[at].value)}</b>
          </div>
          <small>
            주식 {format(rows[at].stocks)} · 현금 {format(rows[at].cash)}
          </small>
          {rows[at].fx && (
            <div>
              <small>
                1 USD = {quote(rows[at].fx!.rate)} · {rows[at].fx!.day} 기준
              </small>
            </div>
          )}
          <Plot
            lines={[value]}
            at={at}
            choose={choose}
            money={won ? "₩" : "$"}
          />
          <div className="pfScale">
            <input
              type="range"
              aria-label="차트 거래일"
              aria-valuetext={rows[at].day}
              min="0"
              max={last}
              value={at}
              onChange={(e) => choose(+e.target.value)}
            />
            <div className="row">
              <small>{rows[0].day}</small>
              <span className="spacer" />
              <small>{rows[last].day}</small>
            </div>
          </div>
          {last === 0 && <p>두 거래일 이상 모이면 변화가 선으로 표시됩니다.</p>}
          {history.some((d) => d.day >= start && d.value == null) && (
            <p>보유 종목 종가가 누락된 날은 비워 두었습니다.</p>
          )}
          <small>
            FRED 가격지수 · 내 성과는 같은 기간 내 수익률에서 지수 수익률을 뺀
            차이입니다. 지수 업데이트가 늦으면 마지막 공통일로 비교합니다.
          </small>
          <details>
            <summary>계산 기준</summary>
            <p>
              선택 기간의 첫 평가일 종가에서 0%로 시작합니다. 입금은 장 시작,
              출금은 장 종료로 보고 (당일 총 자산 + 출금액)을 (직전 총 자산 +
              입금액)으로 나눈 배율을 누적합니다. 종가가 누락되면 다음
              평가일까지 합산합니다.
            </p>
            <p>
              매매와 환전은 내부 이동입니다. 원화와 달러 현금을 모두 포함합니다.
              포트폴리오는 기록한 배당금·수수료·세금을 포함하며 비교 지수는
              배당을 제외합니다. 주식 분할은 자동 반영하지 않습니다. 시작일
              지수가 없으면 더 짧은 기간을 선택해 주세요.
            </p>
          </details>
        </>
      )}
    </section>
  );
}
