import { cachedAccount } from "./currency";
import { useMemo, useState, useEffect } from "react";
import { api } from "../../shared/api";
import {
  mergeReport,
  reportQuery,
  type Snapshot,
  type Filters,
} from "./reportCache";

// One tab-local snapshot. Financial records must not survive the tab.
let previous: { report: Snapshot; filters: Filters } | undefined;
export function usePortfolio(active: boolean) {
  const [filters, setFilters] = useState<Filters>(
    () =>
      previous?.filters ?? { symbol: "", from: "", to: "", bucket: "month" },
  );
  const [snapshot, setSnapshot] = useState(() => previous);
  const [retry, bump] = useState(0);
  const [error, fail] = useState(false);
  const query = reportQuery(filters);
  useEffect(() => {
    if (!active) return;
    let pending: AbortController | undefined;
    async function check() {
      if (pending) return;
      const controller = new AbortController();
      pending = controller;
      try {
        const base = previous?.report;
        const delta = await api(
          "portfolio?" + query + "&" + new URLSearchParams(base?.versions),
          undefined,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        const report = mergeReport(base, delta);
        if (report !== base || previous?.filters !== filters) {
          previous = { report, filters };
          setSnapshot(previous);
        }
        fail(false);
      } catch {
        if (!controller.signal.aborted) fail(true);
      } finally {
        pending = undefined;
      }
    }
    function visible() {
      if (!document.hidden) void check();
    }
    void check();
    const timer = setInterval(visible, 60000);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("focus", visible);
    window.addEventListener("online", visible);
    return () => {
      pending?.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("focus", visible);
      window.removeEventListener("online", visible);
    };
  }, [active, filters, query, retry]);
  return {
    data: snapshot?.report,
    pending: !snapshot || reportQuery(snapshot.filters) !== query,
    error,
    filters,
    change: (patch: Partial<Filters>) =>
      setFilters((f) => ({ ...f, ...patch })),
    refresh: () => bump((n) => n + 1),
  };
}

export function usePortfolioBenchmark(active: boolean) {
  const { data, error, refresh } = usePortfolio(active);
  const portfolio = useMemo(() => {
    if (!data) return;
    const converted = cachedAccount(data, null, false);
    const history =
      converted?.history ??
      (data.cash.some((e) => Number(e.krw) !== 0) ? [] : data.history);
    const returns = new Map<string, number>();
    for (let i = 1; i < history.length; i++) {
      const d = history[i],
        prev = history[i - 1];
      if (
        d.negative ||
        prev.negative ||
        d.cash < 0 ||
        prev.cash < 0 ||
        prev.value == null ||
        prev.value <= 0 ||
        d.value == null ||
        d.factor == null
      )
        continue;
      returns.set(prev.day + "/" + d.day, d.factor - 1);
    }
    return returns;
  }, [data]);
  return { portfolio, portfolioError: error, retryPortfolio: refresh };
}
