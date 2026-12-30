import type { Comparisons } from "./correlation";
import { useTabState } from "../../shared/listSession";
import { useIndicators } from "./useIndicators";
import { useColumns } from "./useColumns";
import type { Stock } from "../../shared/market";
import { satisfies, valid, type Rule } from "./screening";

export function useScreening(rows: Stock[], comparisons: Comparisons) {
  const [expanded, toggle] = useTabState("/", "expanded", false),
    [rules, set] = useTabState<Rule[]>("/", "rules", []),
    [any, mode] = useTabState("/", "any", false),
    [rank, sort] = useTabState<number | string | null>("/", "rank", null),
    [ascending, direction] = useTabState("/", "ascending", false);
  const columns = useColumns(rows, comparisons.lists);
  const active = columns.extra.length > 0 || expanded || rules.length > 0;
  const indicators = useIndicators(
    rows,
    active,
    rules,
    columns.compiled,
    comparisons,
  );
  const { values, columnValues, formulas } = indicators;
  function update(next: Rule[], or = any) {
    set(next);
    mode(or);
    if (typeof rank === "number") sort(null);
  }
  const ready = rules.every(valid) && formulas.every((x) => !x.error);
  function accepts(s: Stock) {
    if (!rules.length) return true;
    if (!ready || indicators.loading || !values.get(s.symbol)?.length)
      return false;
    return satisfies(rules, values.get(s.symbol)!, any);
  }
  function compare(a: Stock, b: Stock) {
    if (rank === null) return 0;
    const get = (s: Stock) =>
      typeof rank === "string"
        ? columnValues.get(rank)?.get(s.symbol)
        : values.get(s.symbol)![rank];
    const x = get(a),
      y = get(b);
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return ascending ? x - y : y - x;
  }
  return {
    ...indicators,
    columns,
    active,
    expanded,
    toggle,
    rules,
    any,
    update,
    accepts,
    compare,
    rank,
    sort,
    ascending,
    direction,
    rankBy: (i: number | string) => {
      sort(i);
      direction(rank === i ? !ascending : false);
    },
    ready,
  };
}
