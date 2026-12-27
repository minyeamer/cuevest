import { useTabState } from "../../shared/listSession";
import { prepare } from "./indicators";
import { useColumns, useColumnValues } from "./useColumns";
import { useEffect, useState, useMemo } from "react";
import { api } from "../../shared/api";
import type { Stock } from "../../shared/market";
import {
  satisfies,
  measure,
  valid,
  type Rule,
  type History,
} from "./screening";

export function useScreening(rows: Stock[]) {
  const [expanded, toggle] = useTabState("/", "expanded", false),
    [rules, set] = useTabState<Rule[]>("/", "rules", []),
    [any, mode] = useTabState("/", "any", false),
    [data, load] = useState<History[]>(),
    [error, fail] = useState(false),
    [nonce, retry] = useState(0),
    [rank, sort] = useTabState<number | string | null>("/", "rank", null),
    [ascending, direction] = useTabState("/", "ascending", false);
  const columns = useColumns();
  const columnValues = useColumnValues(columns, rows, data);
  const active = columns.extra.length > 0 || expanded || rules.length > 0;
  useEffect(() => {
    if (!active || !rows.length) return;
    const controller = new AbortController();
    fail(false);
    api("screen/metrics", undefined, controller.signal)
      .then(load)
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [active, rows, nonce]);
  function update(next: Rule[], or = any) {
    set(next);
    mode(or);
    if (typeof rank === "number") sort(null);
  }
  const formulas = useMemo(() => rules.map(prepare), [rules]);
  const values = useMemo(() => {
    const histories = new Map(data?.map((h) => [h.symbol, h]));
    return new Map(
      rows.map((s) => [
        s.symbol,
        rules.map((r, i) =>
          r.key === "formula"
            ? (formulas[i].run?.(s, histories.get(s.symbol)) ?? null)
            : measure(r, s, histories.get(s.symbol)),
        ),
      ]),
    );
  }, [data, rows, rules, formulas]);
  const ready = rules.every(valid) && formulas.every((x) => !x.error);
  function accepts(s: Stock) {
    if (!rules.length) return true;
    if (!ready || !data) return false;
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
    formulas,
    columns,
    columnValues,
    active,
    expanded,
    toggle,
    rules,
    any,
    update,
    values,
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
    error,
    loading: !data,
    retry: () => retry(nonce + 1),
    count: data?.filter((d) => d.metrics).length ?? 0,
  };
}
