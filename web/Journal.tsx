import { useEffect, useState, useRef } from "react";
import { api, type Stock } from "./app";

type Fill = { price: string; qty: string; reason: string };
type Exit = Fill & { sold: string };
type Trade = Fill & {
  id: number;
  revision: number;
  symbol: string;
  note: number | null;
  bought: string;
  review: string;
  sales: Exit[];
};
type RecordRow = Trade & {
  title: string | null;
  profit: number | null;
  rate: number | null;
  remaining: string;
};
type Link = { id: number; symbol: string; title: string };
const blank = { price: "", qty: "", reason: "" };
const now = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(new Date())
    .replace(" ", "T");
const amount = (v: number) =>
  v.toLocaleString("en-US", { maximumFractionDigits: 8 });
const money = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
  });
const status = (t: RecordRow) =>
  !t.sales.length ? "보유" : Number(t.remaining) > 0 ? "부분 매도" : "청산";

function Fields({
  value,
  update,
  stamp,
  change,
  side,
  min,
}: {
  value: Fill;
  update: (v: Fill) => void;
  stamp: string;
  change: (v: string) => void;
  side: string;
  min?: string;
}) {
  return (
    <div className="executions">
      <label>
        {side} 시점
        <input
          type="datetime-local"
          required
          min={min}
          value={stamp}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      {(["price", "qty"] as const).map((k) => (
        <label key={k}>
          {k === "price" ? "주당 가격 ($)" : "수량 (주)"}
          <input
            type="text"
            inputMode="decimal"
            pattern="[0-9]{1,12}([.][0-9]{1,8})?"
            title="양수, 소수점 아래 최대 8자리"
            required
            value={value[k]}
            onChange={(e) => update({ ...value, [k]: e.target.value })}
          />
        </label>
      ))}
      <label className="wide">
        {side} 근거
        <input
          value={value.reason}
          placeholder="판단 근거, 확인한 지표, 거래 계획"
          onChange={(e) => update({ ...value, reason: e.target.value })}
        />
      </label>
    </div>
  );
}

export function Journal({
  rows,
  symbol,
  noteId,
  openNote,
  close,
}: {
  rows: Stock[];
  symbol: string;
  noteId?: number;
  openNote: (symbol: string, id: number) => void;
  close: () => void;
}) {
  const [trades, set] = useState<RecordRow[]>([]),
    [notes, links] = useState<Link[]>([]),
    [s, filter] = useState(symbol),
    [phase, show] = useState(""),
    [draft, edit] = useState<Trade>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const frame = useRef<HTMLDivElement>(null);
  const start = (t?: Trade) => {
    edit(t);
    fail("");
    frame.current?.scrollTo(0, 0);
  };
  async function load() {
    wait(true);
    try {
      const [a, b] = await Promise.all([api("journal"), api("notes")]);
      set(a);
      links(b);
    } catch {
      fail("일지와 노트를 불러오지 못했습니다. 다시 열어 주세요.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  const editing = !!draft;
  useEffect(() => {
    if (!editing) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [editing]);
  const leave = () => !draft || confirm("저장하지 않은 내용을 버릴까요?");
  async function save(t: Trade, remove = false) {
    if (
      remove &&
      !confirm(t.symbol + " 매매 기록을 삭제할까요? 연결된 노트는 유지됩니다.")
    )
      return;
    if (!remove) {
      if (
        [t, ...t.sales].some((f) => !(Number(f.price) > 0 && Number(f.qty) > 0))
      ) {
        fail("가격과 수량은 0보다 커야 합니다.");
        return;
      }
      if (t.sales.some((x) => x.sold < t.bought)) {
        fail("매도 시점은 매수 이후여야 합니다.");
        return;
      }
      if (
        t.sales.reduce((n, x) => n + Number(x.qty), 0) >
        Number(t.qty) + 1e-8
      ) {
        fail("매도 수량이 매수 수량보다 많습니다.");
        return;
      }
    }
    wait(true);
    try {
      const {
        id,
        revision,
        symbol,
        note,
        bought,
        price,
        qty,
        reason,
        review,
        sales,
      } = t;
      await api("journal", {
        id,
        revision,
        symbol,
        note,
        bought,
        price,
        qty,
        reason,
        review,
        sales,
        remove,
      });
      if (!remove) {
        show("");
        filter(symbol);
      }
      start();
      await load();
    } catch {
      fail("저장하지 못했습니다. 입력값과 다른 창의 수정 여부를 확인하세요.");
      wait(false);
    }
  }
  const symbols = [
    ...new Set([...rows, ...trades, ...notes].map((t) => t.symbol)),
  ].sort();
  const filtered = trades.filter(
    (t) =>
      (!s || s === t.symbol) &&
      (!noteId || t.note === noteId) &&
      (!phase || phase === status(t)),
  );
  const pnl = filtered.reduce((v, t) => v + (t.profit ?? 0), 0);
  const linked = notes.find((n) => n.id === noteId);
  const options = symbols.map((k) => <option key={k}>{k}</option>);
  return (
    <div className="mask workspace" ref={frame}>
      <div role="dialog" aria-label="매매 복기" className="sheet journal">
        <div className="row">
          <h2>매매 복기</h2>
          <small>미국 동부 시간 · USD</small>
          <span className="spacer" />
          <button
            disabled={busy}
            onClick={() => {
              if (leave()) close();
            }}
          >
            닫기 ×
          </button>
        </div>
        {linked && (
          <button
            onClick={() => {
              if (leave()) openNote(linked.symbol, linked.id);
            }}
          >
            ← {linked.title}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        {draft ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save(draft);
            }}
          >
            <fieldset disabled={busy}>
              <div className="row noteTools">
                <select
                  required
                  aria-label="매매 종목"
                  disabled={!!draft.id || !!noteId}
                  value={draft.symbol}
                  onChange={(e) =>
                    edit({ ...draft, symbol: e.target.value, note: null })
                  }
                >
                  <option value="">종목 선택</option>
                  {options}
                </select>
                <select
                  aria-label="분석 노트 연결"
                  disabled={!!noteId}
                  value={draft.note ?? ""}
                  onChange={(e) =>
                    edit({ ...draft, note: Number(e.target.value) || null })
                  }
                >
                  <option value="">노트 연결 안 함</option>
                  {notes
                    .filter((n) => n.symbol === draft.symbol)
                    .map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title}
                      </option>
                    ))}
                </select>
              </div>
              <Fields
                value={draft}
                stamp={draft.bought}
                side="매수"
                change={(bought) => edit({ ...draft, bought })}
                update={(f) => edit({ ...draft, ...f })}
              />
              {draft.sales.map((x, i) => {
                const update = (p: Partial<Exit>) =>
                  edit({
                    ...draft,
                    sales: draft.sales.map((y, j) =>
                      i === j ? { ...y, ...p } : y,
                    ),
                  });
                return (
                  <div key={i} className="exit">
                    <div className="row">
                      <b>매도 {i + 1}</b>
                      <span className="spacer" />
                      <button
                        type="button"
                        onClick={() =>
                          edit({
                            ...draft,
                            sales: draft.sales.filter((_, j) => i !== j),
                          })
                        }
                      >
                        행 삭제
                      </button>
                    </div>
                    <Fields
                      value={x}
                      side="매도"
                      stamp={x.sold}
                      min={draft.bought}
                      change={(sold) => update({ sold })}
                      update={update}
                    />
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  edit({
                    ...draft,
                    sales: [...draft.sales, { ...blank, sold: now() }],
                  })
                }
              >
                ＋ 매도 추가
              </button>
              <label className="reflection">
                복기
                <textarea
                  placeholder="잘한 점과 놓친 신호, 다음 거래에서 바꿀 점"
                  value={draft.review}
                  onChange={(e) => edit({ ...draft, review: e.target.value })}
                />
              </label>
              <div className="row">
                <button className="active" type="submit">
                  기록 저장
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (leave()) start();
                  }}
                >
                  취소
                </button>
                <small>매도 행을 비워 두면 보유 중으로 기록합니다.</small>
              </div>
            </fieldset>
          </form>
        ) : (
          <>
            <div className="row noteTools">
              <select
                aria-label="일지 종목 필터"
                disabled={!!noteId}
                value={s}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">전체 종목</option>
                {options}
              </select>
              <select
                aria-label="거래 상태"
                value={phase}
                onChange={(e) => show(e.target.value)}
              >
                <option value="">전체 상태</option>
                {["보유", "부분 매도", "청산"].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <span className="spacer" />
              <button
                className="active"
                disabled={busy}
                onClick={() =>
                  start({
                    ...blank,
                    id: 0,
                    revision: 0,
                    symbol: s,
                    note: noteId ?? null,
                    bought: now(),
                    review: "",
                    sales: [],
                  })
                }
              >
                ＋ 매매 기록
              </button>
            </div>
            <div className="row focusbar">
              <b>{filtered.length}건</b>
              <span className="spacer" />
              실현 손익{" "}
              <b>
                {filtered.some((t) => t.profit !== null) ? money(pnl) : "—"}
              </b>
            </div>
            <small>
              수익률은 실현 손익을 매도한 주식의 매입 금액으로 나눈 값입니다.
              수수료·세금·환율은 제외합니다.
            </small>
            {!filtered.length && (
              <p>
                {busy
                  ? "불러오는 중…"
                  : "표시할 기록이 없습니다. 매수 기록부터 남겨 보세요."}
              </p>
            )}
            {filtered.map((t) => (
              <article key={t.id} className="entry">
                <div className="row">
                  <b>{t.symbol}</b>
                  <em>{status(t)}</em>
                  <small>잔량 {amount(+t.remaining)}주</small>
                  <span className="spacer" />
                  {t.profit !== null && (
                    <b
                      className={
                        t.profit > 0 ? "up" : t.profit < 0 ? "down" : ""
                      }
                    >
                      {money(t.profit)} · {t.rate!.toFixed(2)}%
                    </b>
                  )}
                </div>
                {[{ ...t, sold: t.bought }, ...t.sales].map((f, i) => (
                  <div className="fillRow" key={i}>
                    <small>
                      {i ? "매도" : "매수"} · {f.sold.replace("T", " ")}
                    </small>{" "}
                    <b>
                      {amount(+f.qty)}주 × ${amount(+f.price)}
                    </b>
                    {f.reason && <div>{f.reason}</div>}
                  </div>
                ))}
                {t.review && <p>{t.review}</p>}
                <div className="row">
                  {t.note && (
                    <button onClick={() => openNote(t.symbol, t.note!)}>
                      노트 · {t.title} ↗
                    </button>
                  )}
                  <span className="spacer" />
                  <button disabled={busy} onClick={() => start(t)}>
                    {+t.remaining > 0 ? "매도 · 수정" : "수정"}
                  </button>
                  <button disabled={busy} onClick={() => save(t, true)}>
                    삭제
                  </button>
                </div>
              </article>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
