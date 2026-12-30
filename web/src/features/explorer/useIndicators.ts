import { correlations, type Comparisons } from "./correlation";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../shared/api";
import type { Stock } from "../../shared/market";
import {
  type Entry,
  missing,
  readSeries,
  readTab,
  writeSeries,
  writeTab,
} from "./screenCache";
import type { useColumns } from "./useColumns";
import { prepare } from "./indicators";
import { measure, type History, type Rule } from "./screening";

type Result = {
  version: string;
  rules: (number | null)[];
  columns: (number | null)[];
  financial: boolean;
};
type Snapshot = {
  dependencies?: string;
  signature: string;
  results: Record<string, Result>;
};
type Columns = ReturnType<typeof useColumns>["compiled"];

export function useIndicators(
  rows: Stock[],
  active: boolean,
  rules: Rule[],
  columns: Columns,
  {
    lists,
    portfolio,
    requestPortfolio,
    portfolioError,
    retryPortfolio,
  }: Comparisons,
) {
  const formulas = useMemo(() => rules.map(prepare), [rules]);
  const benchmarks = useMemo(
    () => [
      ...formulas.flatMap((f) => f.run?.benchmarks ?? []),
      ...columns.flatMap((c) => c.run.benchmarks),
    ],
    [formulas, columns],
  );
  const personal = benchmarks.some((b) => b.field === "portfolio");
  const grouped = benchmarks.some((b) => b.field === "watchlist");
  useEffect(() => {
    requestPortfolio(personal && rows.length > 0);
  }, [personal, rows.length, requestPortfolio]);
  const signature = useMemo(
    () => JSON.stringify([rules, columns.map((c) => c.source)]),
    [rules, columns],
  );
  const [snapshot, show] = useState<Snapshot>(() =>
    readTab<Snapshot>(
      "indicators",
      { signature: "", results: {} },
      (value) =>
        typeof value.signature === "string" &&
        !!value.results &&
        Object.values(value.results).every(
          (r) => Array.isArray(r.rules) && Array.isArray(r.columns),
        ),
    ),
  );
  const [error, fail] = useState(false);
  const [nonce, retry] = useState(0);
  const memory = useRef(new Map<string, Entry<History | null>>());
  const results =
    snapshot.signature === signature ? snapshot.results : undefined;
  useEffect(() => {
    if (!active || !rows.length || (personal && !portfolio)) return;
    const controller = new AbortController();
    const { signal } = controller;
    const history = memory.current;
    async function update() {
      fail(false);
      const dependencies = benchmarks.length
        ? JSON.stringify([
            grouped ? lists : null,
            personal ? [...portfolio!] : null,
            rows.map((s) => [
              s.symbol,
              s.cik,
              s.sector,
              s.industry,
              s.price_version,
            ]),
          ])
        : undefined;
      const rebuild = dependencies !== snapshot.dependencies;
      const changed = rebuild
        ? rows
        : rows.filter((s) => results?.[s.symbol]?.version !== s.version);
      if (!changed.length) return;
      const required = benchmarks.length ? rows : changed;
      const cold = required.filter((s) => !history.has(s.symbol));
      const saved = await readSeries(
        "histories",
        cold.map((s) => s.symbol),
      );
      if (signal.aborted) return;
      for (const [key, item] of saved) history.set(key, item);
      const needed = missing(required, history, "history_version");
      for (let i = 0; i < needed.length; i += 500) {
        const batch = needed.slice(i, i + 500);
        const params = new URLSearchParams();
        for (const s of batch) params.append("s", s.symbol);
        const data: History[] = await api(
          "screen/metrics?" + params,
          undefined,
          signal,
        );
        if (signal.aborted) return;
        const lookup = new Map(data.map((h) => [h.symbol, h]));
        const entries = new Map<string, Entry<History | null>>();
        for (const s of batch) {
          const entry = {
            version: s.history_version,
            value: lookup.get(s.symbol) ?? null,
          };
          entries.set(s.symbol, entry);
          history.set(s.symbol, entry);
        }
        void writeSeries("histories", entries);
      }
      const values = correlations(
        rows,
        (symbol) => history.get(symbol)?.value ?? undefined,
        benchmarks,
        lists,
        portfolio,
      );
      const next: Snapshot = {
        dependencies,
        signature,
        results: Object.fromEntries(
          rows.map((s) => {
            const old = results?.[s.symbol];
            if (!rebuild && old?.version === s.version) return [s.symbol, old];
            const stored = history.get(s.symbol)?.value ?? undefined;
            const h =
              stored && benchmarks.length
                ? { ...stored, correlations: values.get(s.symbol) }
                : stored;
            return [
              s.symbol,
              {
                version: s.version,
                rules: rules.map((r, i) =>
                  r.key === "formula"
                    ? (formulas[i].run?.(s, h) ?? null)
                    : measure(r, s, h),
                ),
                columns: columns.map((c) => c.run(s, h)),
                financial: !!h?.metrics,
              },
            ];
          }),
        ),
      };
      show(next);
      if (!personal) writeTab("indicators", next);
    }
    update().catch(() => {
      if (!signal.aborted) fail(true);
    });
    return () => controller.abort();
  }, [
    active,
    rows,
    rules,
    columns,
    signature,
    results,
    formulas,
    nonce,
    benchmarks,
    snapshot.dependencies,
    lists,
    portfolio,
    personal,
    grouped,
  ]);
  const values = useMemo(
    () =>
      new Map(rows.map((s) => [s.symbol, results?.[s.symbol]?.rules ?? []])),
    [results, rows],
  );
  const columnValues = useMemo(
    () =>
      new Map(
        columns.map((c, i) => [
          c.name,
          new Map(
            rows.map((s) => [
              s.symbol,
              results?.[s.symbol]?.columns[i] ?? null,
            ]),
          ),
        ]),
      ),
    [results, rows, columns],
  );
  return {
    formulas,
    values,
    columnValues,
    portfolioUnavailable:
      personal &&
      !!portfolio &&
      !portfolioError &&
      !error &&
      !!results &&
      benchmarks.some(
        (b) => b.field === "portfolio" && portfolio.size < b.days,
      ),
    error: error || (personal && portfolioError),
    loading: active && !results,
    retry: () => {
      if (personal) retryPortfolio();
      retry((n) => n + 1);
    },
    count: rows.filter((s) => results?.[s.symbol]?.financial).length,
  };
}
