import { Select, CloseButton } from "../../shared/ui/Controls";
import { useEffect, useState } from "react";
import { api } from "../../shared/api";
import type { Stock } from "../../shared/market";
export type Watch = {
  id: number;
  revision: number;
  name: string;
  symbols: string[];
};
export function GroupSelect({
  lists,
  id,
  onChange,
}: {
  lists: Watch[];
  id: number;
  onChange: (id: number) => void;
}) {
  return (
    <Select
      aria-label="관심종목 그룹"
      className="groupSelect"
      value={id}
      onChange={(e) => onChange(+e.target.value)}
    >
      <option value={0}>전체 종목</option>
      {lists.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name} ({g.symbols.length})
        </option>
      ))}
    </Select>
  );
}
export function Watchlists({
  lists,
  stock,
  rows,
  refresh,
  close,
  page = false,
  apply,
}: {
  lists: Watch[];
  stock: string;
  rows: Stock[];
  refresh: () => Promise<void>;
  close?: () => void;
  page?: boolean;
  apply: (id: number) => void;
}) {
  const [draft, edit] = useState<Watch>(),
    [q, search] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  useEffect(() => {
    if (!draft) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [!!draft]);
  async function save(g: Watch, remove = false) {
    if (
      remove &&
      !confirm(
        g.name +
          " 그룹과 구성 목록을 삭제할까요? 분석 노트와 매매 기록은 유지됩니다.",
      )
    )
      return;
    wait(true);
    fail("");
    try {
      await api("watchlists", { ...g, remove });
      edit(undefined);
      search("");
      await refresh();
    } catch {
      fail(
        "그룹 이름이 중복되거나 다른 창에서 변경되었습니다. 목록을 확인하세요.",
      );
      await refresh().catch(() => {});
    } finally {
      wait(false);
    }
  }
  function toggle(g: Watch, s: string) {
    return {
      ...g,
      symbols: g.symbols.includes(s)
        ? g.symbols.filter((k) => k !== s)
        : [...g.symbols, s],
    };
  }
  const matches = rows.filter((r) =>
    (r.symbol + " " + r.name).toLowerCase().includes(q.trim().toLowerCase()),
  );
  const dismiss = () => {
    if (!busy && (!draft || confirm("편집을 취소하고 닫을까요?"))) close?.();
  };
  return (
    <div
      className={page ? "featurePage" : "mask workspace"}
      onClick={(e) => {
        if (!page && e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        role={page ? "region" : "dialog"}
        className="sheet"
        aria-label="관심종목 관리"
      >
        <div className="row">
          <h2>{stock ? stock + " · " : ""}관심종목 그룹</h2>
          <span className="spacer" />
          {!page && <CloseButton disabled={busy} onClick={dismiss} />}
        </div>
        {error && <p role="alert">{error}</p>}
        {!draft ? (
          <>
            <div className="row noteTools">
              <button
                disabled={busy}
                className="active"
                onClick={() =>
                  edit({
                    id: 0,
                    name: "",
                    revision: 0,
                    symbols: stock ? [stock] : [],
                  })
                }
              >
                ＋ 새 그룹
              </button>
              <small>
                {stock
                  ? "여러 그룹에 동시에 담을 수 있습니다."
                  : "그룹을 선택하면 해당 종목만 탐색합니다."}
              </small>
            </div>
            {lists.map((g) => (
              <article key={g.id}>
                <div className="row">
                  <button
                    className="watchName"
                    disabled={busy}
                    onClick={() => apply(g.id)}
                  >
                    {g.name} · {g.symbols.length}
                  </button>
                  <span className="spacer" />
                  {stock && (
                    <button
                      disabled={busy}
                      className={g.symbols.includes(stock) ? "active" : ""}
                      onClick={() => save(toggle(g, stock))}
                    >
                      {g.symbols.includes(stock) ? "✓ 담김 · 빼기" : "＋ 담기"}
                    </button>
                  )}
                  <button disabled={busy} onClick={() => edit(g)}>
                    편집
                  </button>
                  <button disabled={busy} onClick={() => save(g, true)}>
                    삭제
                  </button>
                </div>
                <small>{g.symbols.join(" · ") || "종목을 추가하세요."}</small>
              </article>
            ))}
          </>
        ) : (
          <>
            <div className="row noteTools">
              <input
                placeholder="그룹 이름"
                aria-label="그룹 이름"
                maxLength={48}
                value={draft.name}
                disabled={busy}
                onChange={(e) => edit({ ...draft, name: e.target.value })}
              />
              <button
                disabled={busy || !draft.name.trim()}
                className="active"
                onClick={() => save(draft)}
              >
                저장
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  edit(undefined);
                  search("");
                  fail("");
                }}
              >
                취소
              </button>
            </div>
            <div className="row">
              <b>선택 {draft.symbols.length}</b>
              {draft.symbols.map((s) => (
                <button
                  key={s}
                  disabled={busy}
                  onClick={() => edit(toggle(draft, s))}
                >
                  {s} ×
                </button>
              ))}
            </div>
            <input
              type="search"
              className="watchQuery"
              placeholder="티커 또는 기업명 검색"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <div className="watchChoices">
              {matches.map((s) => (
                <label key={s.symbol}>
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={draft.symbols.includes(s.symbol)}
                    onChange={() => edit(toggle(draft, s.symbol))}
                  />
                  <b>{s.symbol}</b> {s.name}
                </label>
              ))}
              {!matches.length && "검색 결과가 없습니다."}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
