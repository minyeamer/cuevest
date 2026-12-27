import { useEffect, useState, useMemo } from "react";
import { api } from "../../shared/api";
import type { Stock } from "../../shared/market";
import { matches, measure, valid, type Rule, type History } from "./screening";

export function useScreening(rows: Stock[], go: (page: number) => void) {
  const [expanded, toggle] = useState(false),
    [rules, set] = useState<Rule[]>([]),
    [any, mode] = useState(false),
    [data, load] = useState<History[]>(),
    [error, fail] = useState(false),
    [nonce, retry] = useState(0),
    [rank, sort] = useState<number | null>(null),
    [ascending, direction] = useState(false);
  const active = expanded || rules.length > 0;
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
    sort(null);
    go(0);
  }
  const values = useMemo(() => {
    const histories = new Map(data?.map((h) => [h.symbol, h]));
    return new Map(
      rows.map((s) => [
        s.symbol,
        rules.map((r) => measure(r, s, histories.get(s.symbol))),
      ]),
    );
  }, [data, rows, rules]);
  const ready = rules.every(valid);
  function accepts(s: Stock) {
    if (!rules.length) return true;
    if (!ready || !data) return false;
    const check = (r: Rule, i: number) => matches(r, values.get(s.symbol)![i]);
    return any ? rules.some(check) : rules.every(check);
  }
  function compare(a: Stock, b: Stock) {
    if (rank === null) return 0;
    const x = values.get(a.symbol)![rank],
      y = values.get(b.symbol)![rank];
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return ascending ? x - y : y - x;
  }
  return {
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
    rankBy: (i: number) => {
      sort(i);
      direction(rank === i ? !ascending : false);
      go(0);
    },
    ready,
    error,
    loading: !data,
    retry: () => retry(nonce + 1),
    count: data?.filter((d) => d.metrics).length ?? 0,
  };
}
