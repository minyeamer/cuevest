import { useState } from "react";
import { api } from "./app";
import { usd, percent } from "./portfolioFormat";
import type { Daily } from "./Performance";

const labels = {
  deposit: "입금",
  withdrawal: "출금",
  dividend: "배당금",
  fee: "매매 수수료",
  tax: "세금",
  buy: "매수",
  sell: "매도",
};
type Kind = keyof typeof labels;
export type Movement = {
  id: number | null;
  revision: number | null;
  day: string;
  kind: Kind;
  amount: string;
  symbol: string;
  memo: string;
  balance: number;
};

export function Cash({
  entries,
  today,
  stockValue,
  history,
  reload,
  journal,
}: {
  entries: Movement[];
  today: string;
  stockValue: number | null;
  history: Daily[];
  reload: () => void;
  journal: (s: string) => void;
}) {
  const [draft, edit] = useState<Movement | null>(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(false),
    [expanded, show] = useState(false);
  const cash = entries[0]?.balance ?? 0;
  const sum = (...kinds: Kind[]) =>
    entries.reduce(
      (total, e) => (kinds.includes(e.kind) ? total + Number(e.amount) : total),
      0,
    );
  const net = sum("deposit", "withdrawal");
  const value = stockValue == null ? null : stockValue + cash;
  const firstNegative = [...entries].reverse().find((e) => e.balance < 0);
  const last = [...history].reverse().find((d) => d.value != null);
  const gain = history.reduce<number | null>(
    (n, d) =>
      d.value == null
        ? n
        : n == null || d.factor == null || d.cash < 0
          ? null
          : n * d.factor,
    1,
  );
  function start(e?: Movement) {
    fail(false);
    edit(
      e
        ? {
            ...e,
            amount: e.amount
              .replace(/^-/, "")
              .replace(/(\.\d*?)0+$/, "$1")
              .replace(/\.$/, ""),
          }
        : {
            id: null,
            revision: null,
            kind: "deposit",
            amount: "",
            symbol: "",
            memo: "",
            balance: 0,
            day: today,
          },
    );
  }
  async function save(e: Movement, remove = false) {
    if (
      busy ||
      (remove &&
        !confirm(
          e.day +
            " " +
            labels[e.kind] +
            " " +
            usd(Number(e.amount)) +
            " 기록을 삭제할까요?",
        ))
    )
      return;
    wait(true);
    fail(false);
    try {
      await api("cash", { ...e, remove });
      edit(null);
      show(true);
      reload();
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <section>
      <div className="row">
        <h2>전체 자산</h2>
        <small>USD · 주식 + 현금</small>
        <span className="spacer" />
        {!draft && (
          <button className="active" onClick={() => start()}>
            + 현금 기록
          </button>
        )}
      </div>
      <div className="pfMetrics">
        <div>
          <small>총 자산</small>
          <b>{usd(value)}</b>
          <small>주식 {usd(stockValue)}</small>
        </div>
        <div>
          <small>현금 잔고</small>
          <b className={cash < 0 ? "down" : ""}>{usd(cash)}</b>
          <small>순입금 {usd(net)}</small>
        </div>
        <div>
          <small>누적 순손익</small>
          <b>{usd(value == null ? null : value - net)}</b>
          <small>
            배당 {usd(sum("dividend"))} · 비용 {usd(0 - sum("tax", "fee"))}
          </small>
        </div>
        <div>
          <small>누적 수익률</small>
          <b>
            {percent(
              !last || gain == null || !entries.some((e) => e.day <= last.day)
                ? null
                : (gain - 1) * 100,
            )}
          </b>
          <small>{last ? last.day + " 종가 기준" : "종가 대기 중"}</small>
        </div>
      </div>
      {firstNegative && (
        <p role="status">
          {firstNegative.day} 현금 잔고가 음수입니다. 최초 매수일 이전의 입금과
          누락된 내역을 확인해 주세요. 음수 잔고를 포함한 기간의 수익률은
          표시하지 않습니다.
        </p>
      )}
      {!entries.length && (
        <p>
          시작 잔고를 입금으로 등록하세요. 매수·매도 대금은 일지에서 자동
          반영합니다.
        </p>
      )}
      {draft && (
        <form
          className="cashForm"
          onSubmit={(e) => {
            e.preventDefault();
            save(draft);
          }}
        >
          <h3>{draft.id ? "현금 기록 수정" : "새 현금 기록"}</h3>
          <div className="cashFields">
            <label>
              일자 (미국 동부)
              <input
                type="date"
                required
                min="1900-01-01"
                max={today}
                value={draft.day}
                onChange={(e) => edit({ ...draft, day: e.target.value })}
              />
            </label>
            <label>
              유형
              <select
                value={draft.kind}
                onChange={(e) =>
                  edit({ ...draft, kind: e.target.value as Kind })
                }
              >
                {Object.entries(labels)
                  .filter(([k]) => k !== "buy" && k !== "sell")
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              금액 (USD)
              <input
                required
                inputMode="decimal"
                placeholder="0.00"
                pattern="[0-9]{1,12}([.][0-9]{1,8})?"
                value={draft.amount}
                onChange={(e) => edit({ ...draft, amount: e.target.value })}
              />
            </label>
            <label>
              종목 (선택)
              <input
                placeholder="AAPL"
                maxLength={10}
                pattern="[A-Z][A-Z0-9.]{0,9}"
                value={draft.symbol}
                onChange={(e) =>
                  edit({ ...draft, symbol: e.target.value.toUpperCase() })
                }
              />
            </label>
            <label>
              메모 (선택)
              <input
                maxLength={450}
                value={draft.memo}
                onChange={(e) => edit({ ...draft, memo: e.target.value })}
              />
            </label>
          </div>
          <small>
            금액은 양수로 입력하세요. 배당금을 세전으로 기록하면 원천징수액은
            세금으로 따로 입력하세요.
          </small>
          <div className="row">
            <span className="spacer" />
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                edit(null);
                fail(false);
              }}
            >
              취소
            </button>
            <button
              className="active"
              disabled={busy || !(Number(draft.amount) > 0)}
            >
              저장
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert">
          저장하지 못했습니다. 입력값과 최신 기록을 확인하세요.
        </p>
      )}
      <button aria-expanded={expanded} onClick={() => show(!expanded)}>
        현금 내역 {entries.length}건 {expanded ? "접기" : "보기"}
      </button>
      {expanded && (
        <>
          <p>
            <small>
              입금 {usd(sum("deposit"))} · 출금 {usd(0 - sum("withdrawal"))} ·
              배당금 {usd(sum("dividend"))} · 수수료 {usd(0 - sum("fee"))} ·
              세금 {usd(0 - sum("tax"))}
            </small>
          </p>
          <div className="pfTable">
            {entries.map((e, i) => (
              <div className="cashRow" key={e.id ?? "trade" + i}>
                <small>{e.day}</small>
                <div>
                  <b>
                    {labels[e.kind]} {e.symbol}
                  </b>
                  <small>{e.memo}</small>
                </div>
                <strong className={Number(e.amount) > 0 ? "up" : "down"}>
                  {usd(Number(e.amount))}
                </strong>
                <small>당일 잔고 {usd(e.balance)}</small>
                <div className="row">
                  {e.id ? (
                    <>
                      <button
                        disabled={busy || !!draft}
                        onClick={() => start(e)}
                      >
                        수정
                      </button>
                      <button
                        disabled={busy || !!draft}
                        onClick={() => save(e, true)}
                      >
                        삭제
                      </button>
                    </>
                  ) : (
                    <button onClick={() => journal(e.symbol)}>매매 일지</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
