import { useMemo, useState } from "react";
import { compile } from "./formula";
import type { Stock } from "../../shared/market";
import type { History } from "./screening";

export const baseColumns = {
  sector: "섹터 / 세부 업종",
  indices: "소속 지수",
  cap: "시가총액",
  c: "종가",
  change: "등락률",
  v: "거래량",
  chart: "최근 90거래일",
};
export type Column = { name: string; source: string };
type Preferences = { hidden: string[]; extra: Column[] };
const storage = "cuevest:columns:v1";
const defaults: Preferences = { hidden: [], extra: [] };
function read(): Preferences {
  try {
    const p: Preferences = JSON.parse(localStorage.getItem(storage) ?? "null");
    if (!Array.isArray(p?.extra) || !Array.isArray(p.hidden)) return defaults;
    for (const c of p.extra) {
      if (typeof c.name !== "string" || typeof c.source !== "string")
        return defaults;
      compile(c.source);
    }
    return p;
  } catch {
    return defaults;
  }
}
export function useColumns() {
  const [prefs, set] = useState(read),
    [open, toggle] = useState(false),
    [error, warn] = useState("");
  function save(next: Preferences) {
    set(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      warn("");
    } catch {
      warn("열 설정을 이 브라우저에 저장하지 못했습니다.");
    }
  }
  const compiled = useMemo(
    () => prefs.extra.map((c) => ({ ...c, run: compile(c.source) })),
    [prefs.extra],
  );
  return {
    ...prefs,
    open,
    toggle,
    error,
    compiled,
    hide: (key: string) =>
      save({
        ...prefs,
        hidden: prefs.hidden.includes(key)
          ? prefs.hidden.filter((x) => x !== key)
          : [...prefs.hidden, key],
      }),
    replace: (extra: Column[]) => save({ ...prefs, extra }),
    reset: () => save(defaults),
  };
}
export function useColumnValues(
  columns: ReturnType<typeof useColumns>,
  rows: Stock[],
  data?: History[],
) {
  return useMemo(() => {
    const lookup = new Map(data?.map((d) => [d.symbol, d]));
    return new Map(
      columns.compiled.map((c) => [
        c.name,
        new Map(rows.map((s) => [s.symbol, c.run(s, lookup.get(s.symbol))])),
      ]),
    );
  }, [data, rows, columns.compiled]);
}
