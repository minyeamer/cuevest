import type { Column } from "./indicators";
import { compile } from "./formula.ts";
export const baseColumns = {
  sector: "섹터 / 세부 업종",
  indices: "소속 지수",
  cap: "시가총액",
  c: "종가",
  change: "등락률",
  v: "거래량",
  chart: "최근 90거래일",
};
export type Preferences = {
  hidden: string[];
  extra: Column[];
  order?: string[];
};
export const keyOf = (c: Column) => "col:" + c.name;
export function layout(p: Preferences) {
  const keys = [...Object.keys(baseColumns), ...p.extra.map(keyOf)];
  return [...new Set([...(p.order ?? []), ...keys])].filter((k) =>
    keys.includes(k),
  );
}
export function move(order: string[], from: string, to: string) {
  const i = order.indexOf(from),
    j = order.indexOf(to);
  if (i < 0 || j < 0 || i === j) return order;
  const result = order.slice();
  result.splice(i, 1);
  result.splice(j, 0, from);
  return result;
}
export function validLayout(p: Preferences) {
  try {
    if (
      !Array.isArray(p?.extra) ||
      !Array.isArray(p.hidden) ||
      !p.hidden.every((k) => Object.hasOwn(baseColumns, k)) ||
      (p.order !== undefined && !Array.isArray(p.order))
    )
      return false;
    for (const c of p.extra) {
      if (
        typeof c.name !== "string" ||
        !c.name ||
        typeof c.source !== "string" ||
        (c.digits !== undefined &&
          (!Number.isInteger(c.digits) || c.digits < 0 || c.digits > 6))
      )
        return false;
      compile(c.source);
    }
    return new Set(p.extra.map(keyOf)).size === p.extra.length;
  } catch {
    return false;
  }
}
