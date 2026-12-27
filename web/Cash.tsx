import type { Account } from "./currency";
import { useEffect, useRef, useState } from "react";
import { api } from "./app";
import { usd, percent, krw, quote } from "./portfolioFormat";
import type { Daily } from "./Performance";

const labels = {
  fx_buy: "원화 → 달러",
  fx_sell: "달러 → 원화",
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
  currency: "USD" | "KRW";
  krw: string;
  won_balance: number;
  clock: string;
  rate: string;
  commission: string;
};

const exchange = (k: Kind) => k === "fx_buy" || k === "fx_sell";
const clean = (amount: string) =>
  amount
    .replace(/^-/, "")
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "");
const amountLabel = (e: Movement) =>
  e.currency === "KRW" ? krw(Number(e.krw)) : usd(Number(e.amount));

export function Cash({
  account,
  unavailable,
  won,
  entries,
  today,
  stockValue,
  history,
  reload,
  journal,
}: {
  account: Account | null;
  unavailable: boolean;
  won: Account | null;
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
  const form = useRef<HTMLFormElement>(null);
  const editing = draft !== null;
  useEffect(() => {
    if (editing) form.current?.scrollIntoView({ block: "nearest" });
  }, [editing]);
  const dollars = entries[0]?.balance ?? 0;
  const local = entries[0]?.won_balance ?? 0;
  const cash = unavailable ? null : (account?.cash ?? dollars);
  const fx = account?.fxCash;
  const isExchange = draft && exchange(draft.kind);
  const gross = draft ? Number(draft.amount) * Number(draft.rate) : 0;
  const settlement = draft
    ? (draft.kind === "fx_buy" ? -gross : gross) - Number(draft.commission)
    : 0;
  const validDeal =
    !isExchange ||
    (gross > 0 &&
      Number(draft.commission) >= 0 &&
      (draft.kind === "fx_buy" || settlement > 0));

  const sum = (...kinds: Kind[]) =>
    entries.reduce(
      (total, e) => (kinds.includes(e.kind) ? total + Number(e.amount) : total),
      0,
    );
  const net = unavailable
    ? null
    : (account?.net ?? sum("deposit", "withdrawal"));
  const value =
    stockValue == null || cash == null
      ? null
      : (account?.stocks ?? stockValue) + cash;
  const money = won ? krw : usd;
  const profit = value == null || net == null ? null : value - net;
  const firstNegative = [...entries]
    .reverse()
    .find((e) => e.balance < 0 || e.won_balance < 0);
  const last = [...history].reverse().find((d) => d.value != null);
  const gain = history.reduce<number | null>(
    (n, d) =>
      d.value == null
        ? n
        : n == null || d.factor == null || d.cash < 0 || d.negative
          ? null
          : n * d.factor,
    1,
  );
  function start(e?: Movement, kind: Kind = "deposit") {
    fail(false);
    edit(
      e
        ? {
            ...e,
            amount: clean(e.currency === "KRW" ? e.krw : e.amount),
            rate: clean(e.rate),
            commission: clean(e.commission),
          }
        : {
            id: null,
            revision: null,
            kind,
            currency: "USD",
            krw: "0",
            won_balance: 0,
            clock: "00:00",
            rate: "",
            commission: "0",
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
            amountLabel(e) +
            " 기록을 삭제할까요?",
        ))
    )
      return;
    wait(true);
    fail(false);
    try {
      await api("cash", {
        ...e,
        remove,
        rate: exchange(e.kind) ? e.rate : "0",
        commission: exchange(e.kind) ? e.commission : "0",
      });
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
        <small>{won ? "KRW" : "USD"} · 주식 + 현금</small>
        <span className="spacer" />
        {!draft && (
          <>
            <button onClick={() => start()}>+ 현금 기록</button>
            <button
              className="active"
              onClick={() => start(undefined, "fx_buy")}
            >
              + 환전 기록
            </button>
          </>
        )}
      </div>
      <div className="pfMetrics">
        <div>
          <small>총 자산</small>
          <b>{money(value)} </b>
          <small>주식 {money(won ? won.stocks : stockValue)}</small>
        </div>
        <div>
          <small>현금 잔고</small>
          <b className={dollars < 0 || local < 0 ? "down" : ""}>
            {money(cash)}
          </b>
          <small>순입금 {money(net)}</small>
        </div>
        <div>
          <small>누적 순손익</small>
          <b>{money(profit)}</b>
          <small>
            배당 {money(account?.dividends ?? sum("dividend"))} · 비용{" "}
            {money(account?.costs ?? 0 - sum("tax", "fee"))}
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
      <div className="row">
        <strong>통화별 현금</strong>
        <span className="spacer" />
        {account && (
          <small>
            평가 환율 {quote(account.latest.rate)} · {account.latest.day}
          </small>
        )}
      </div>
      <div className="pfMetrics fxBalances">
        <div>
          <small>원화 잔고</small>
          <b>{krw(local)}</b>
        </div>
        <div>
          <small>달러 잔고</small>
          <b>{usd(dollars)}</b>
          <small>
            환전 평단가 {fx?.average == null ? "—" : quote(fx.average)}
          </small>
        </div>
        <div>
          <small>실현 환차손익</small>
          <b>{krw(fx?.realized)}</b>
          <small>
            환전 {krw(fx?.saleProfit)} · 기타{" "}
            {krw(fx ? fx.realized - fx.saleProfit : null)}
          </small>
        </div>
        <div>
          <small>미실현 환차손익</small>
          <b>{krw(fx?.unrealized)}</b>
          <small>보유 달러 현금 기준</small>
        </div>
      </div>
      {account?.shortDay && (
        <p role="status">
          {account.shortDay}에 달러가 부족한 시점이 있어 평단가와 현금 환차손익
          계산을 보류했습니다. 입금·환전 시각을 확인하세요.
        </p>
      )}
      <details>
        <summary>환전 평단가와 현금 환차손익</summary>
        <p>
          달러 매수 시 실제 원화 지출액에 수수료를 포함해 이동평균 단가를
          계산합니다. 달러 매도 시 수수료를 차감한 수령액에서 해당 달러 원가를
          빼면 실현 손익입니다. 현재 달러 잔고는 평가 환율로 환산해 미실현
          손익을 계산합니다.
        </p>
        <p>
          달러 입금·배당·주식 매도는 해당일 기준환율로 취득합니다.
          출금·비용·주식 매수에 쓴 달러는 같은 기준환율로 처분한 것으로 봅니다.
          이 현금 손익은 전체 환차손익에 이미 포함됩니다. 환전 수수료 누계{" "}
          {krw(account?.fees)}도 환차손익에 반영됩니다.
        </p>
      </details>
      {won && (
        <>
          <div className="row">
            <strong>누적 순손익 구성</strong>
            <span className="spacer" />
            <small>
              1 USD = {quote(won.latest.rate)} · {won.latest.day} 기준
            </small>
          </div>
          <div className="pfMetrics fxParts">
            {(
              [
                ["주가 손익", won.price],
                ["환차손익 (환전비 포함)", won.exchange],
                ["배당금", won.dividends],
                ["매매 수수료·세금", -won.costs],
              ] as const
            ).map(([name, v]) => (
              <div key={name}>
                <small>{name}</small>
                <b
                  className={
                    v == null || Math.abs(v) < 0.5 ? "" : v > 0 ? "up" : "down"
                  }
                >
                  {krw(v)}
                </b>
              </div>
            ))}
          </div>
          <details>
            <summary>원화 환산과 손익 구분</summary>
            <p>
              각 날짜의 FRED 원달러 환율을 사용합니다. 관측값이 없는 날은 직전
              환율을 적용하며, 새 자료가 들어오면 다시 계산합니다. 직접 기록한
              환전에는 실제 적용 환율과 수수료를 사용합니다.
            </p>
            <p>
              주가 손익은 매일의 달러 기준 실현·미실현 손익 변화를 그날의 환율로
              환산한 합계입니다. 배당과 비용은 기록일 환율을 적용합니다.
              순손익에서 이 항목들을 뺀 환차손익에는 달러 현금의 환율 변동도
              포함됩니다.
            </p>
          </details>
        </>
      )}
      {firstNegative && (
        <p role="status">
          {firstNegative.day} 현금 잔고가 음수입니다. 최초 매수일 이전의 입금과
          누락된 내역을 확인해 주세요. 음수 잔고를 포함한 기간의 수익률은
          표시하지 않습니다.
        </p>
      )}
      {!entries.length && (
        <p>
          시작 잔고를 원화 또는 달러 입금으로 등록하세요. 매수·매도 대금은
          일지에서 자동 반영합니다.
        </p>
      )}
      {draft && (
        <form
          ref={form}
          className="cashForm"
          onSubmit={(e) => {
            e.preventDefault();
            save(draft);
          }}
        >
          <h3>
            {isExchange ? "환전" : "현금"} 기록 {draft.id ? "수정" : "추가"}
          </h3>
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
              시각 (미국 동부)
              <input
                type="time"
                required
                value={draft.clock}
                onChange={(e) => edit({ ...draft, clock: e.target.value })}
              />
            </label>
            <label>
              유형
              <select
                value={draft.kind}
                onChange={(e) =>
                  edit({
                    ...draft,
                    kind: e.target.value as Kind,
                    currency: exchange(e.target.value as Kind)
                      ? "USD"
                      : draft.currency,
                    symbol: "",
                  })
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
            {!isExchange && (
              <label>
                통화
                <select
                  value={draft.currency}
                  onChange={(e) =>
                    edit({
                      ...draft,
                      currency: e.target.value as Movement["currency"],
                    })
                  }
                >
                  <option value="USD">달러 USD</option>
                  <option value="KRW">원화 KRW</option>
                </select>
              </label>
            )}
            <label>
              {isExchange ? "환전 달러" : "금액"} ({draft.currency})
              <input
                required
                inputMode="decimal"
                placeholder="0.00"
                pattern="[0-9]{1,12}([.][0-9]{1,8})?"
                value={draft.amount}
                onChange={(e) => edit({ ...draft, amount: e.target.value })}
              />
            </label>
            {isExchange ? (
              <>
                <label>
                  적용 환율 (원/USD)
                  <input
                    inputMode="decimal"
                    required
                    pattern="[0-9]{1,12}([.][0-9]{1,8})?"
                    value={draft.rate}
                    onChange={(e) => edit({ ...draft, rate: e.target.value })}
                  />
                </label>
                <label>
                  환전 수수료 (원)
                  <input
                    inputMode="decimal"
                    required
                    pattern="[0-9]{1,12}([.][0-9]{1,8})?"
                    value={draft.commission}
                    onChange={(e) =>
                      edit({ ...draft, commission: e.target.value })
                    }
                  />
                </label>
              </>
            ) : (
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
            )}
            <label>
              메모 (선택)
              <input
                maxLength={450}
                value={draft.memo}
                onChange={(e) => edit({ ...draft, memo: e.target.value })}
              />
            </label>
          </div>
          {isExchange ? (
            <>
              <small>
                달러 금액과 1달러당 원화 환율을 입력하세요. 환율에 포함된
                수수료는 0원으로 두세요.
              </small>
              {validDeal ? (
                <p aria-live="polite">
                  원화 {draft.kind === "fx_buy" ? "지출" : "수령"}{" "}
                  <b>{krw(Math.abs(settlement))}</b> · 수수료 포함 단가{" "}
                  {quote(Math.abs(settlement) / Number(draft.amount))}
                </p>
              ) : (
                gross > 0 && <p>수수료와 환전 금액을 확인하세요.</p>
              )}
            </>
          ) : (
            <small>
              금액은 양수로 입력하세요. 배당금을 세전으로 기록하면 원천징수액은
              세금으로 따로 입력하세요.
            </small>
          )}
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
              disabled={busy || !validDeal || !(Number(draft.amount) > 0)}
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
        현금·환전 내역 {entries.length}건 {expanded ? "접기" : "보기"}
      </button>
      {expanded && (
        <>
          {(["USD", "KRW"] as const).map((c) => {
            const amount = (kind: Kind) =>
              entries.reduce(
                (n, e) =>
                  e.kind === kind
                    ? n + Number(c === "USD" ? e.amount : e.krw)
                    : n,
                0,
              );
            const fmt = c === "USD" ? usd : krw;
            return (
              <p key={c}>
                <small>
                  {c} · 입금 {fmt(amount("deposit"))} · 출금{" "}
                  {fmt(-amount("withdrawal") || 0)} · 배당금{" "}
                  {fmt(amount("dividend"))} · 수수료 {fmt(-amount("fee") || 0)}{" "}
                  · 세금 {fmt(-amount("tax") || 0)}
                </small>
              </p>
            );
          })}
          <div className="pfTable">
            {entries.map((e, i) => (
              <div className="cashRow" key={e.id ?? "trade" + i}>
                <small>
                  {e.day} {e.clock}
                </small>
                <div>
                  <b>
                    {labels[e.kind]} {e.symbol}
                  </b>
                  {exchange(e.kind) && (
                    <small>
                      {quote(Number(e.rate))} · 수수료{" "}
                      {krw(Number(e.commission))}
                    </small>
                  )}
                  {e.id && fx?.sales.has(e.id) ? (
                    <small>실현 {krw(fx.sales.get(e.id))}</small>
                  ) : null}
                  <small>{e.memo}</small>
                </div>
                <strong
                  className={
                    Number(e.currency === "KRW" ? e.krw : e.amount) > 0
                      ? "up"
                      : "down"
                  }
                >
                  {amountLabel(e)}
                  {exchange(e.kind) && <small>{krw(Number(e.krw))}</small>}
                </strong>
                <small>
                  당일 잔고
                  <br />
                  {usd(e.balance)} · {krw(e.won_balance)}
                </small>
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
