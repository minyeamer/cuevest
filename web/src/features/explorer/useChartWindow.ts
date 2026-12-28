import { useEffect, useRef, useState } from "react";
import type { ListRange } from "react-virtuoso";
import type { Bar, Stock } from "../../shared/market";
import { api } from "../../shared/api";
import { resume } from "../../shared/listSession";
import { readSeries, writeSeries, missing, type Entry } from "./screenCache";

export function useChartWindow(rows: Stock[], enabled: boolean) {
  const [range, change] = useState<ListRange>(() => {
    const startIndex = Math.max(
      0,
      rows.findIndex((s) => s.symbol === resume?.key),
    );
    return { startIndex, endIndex: startIndex + 15 };
  });
  const cache = useRef(new Map<string, Entry<Bar[]>>());
  const [, paint] = useState(0);
  const [retry, again] = useState(0);
  const [failed, fail] = useState(false);
  const start = Math.max(0, Math.floor((range.startIndex - 10) / 20) * 20);
  const end = Math.ceil((range.endIndex + 21) / 20) * 20;
  const targets = enabled ? rows.slice(start, end) : [];
  const key = JSON.stringify(targets.map((s) => [s.symbol, s.price_version]));
  useEffect(() => {
    if (!enabled || !targets.length) return;
    const controller = new AbortController();
    const { signal } = controller;
    const memory = cache.current;
    const wanted = new Set(targets.map((s) => s.symbol));
    function merge(entries: Map<string, Entry<Bar[]>>) {
      if (!entries.size) return;
      for (const [symbol, entry] of entries) memory.set(symbol, entry);
      for (const symbol of memory.keys()) {
        if (memory.size <= 180) break;
        if (!wanted.has(symbol)) memory.delete(symbol);
      }
      paint((n) => n + 1);
    }
    async function fill() {
      fail(false);
      const cold = targets.filter((s) => !memory.has(s.symbol));
      const saved = await readSeries(
        "charts",
        cold.map((s) => s.symbol),
      );
      if (signal.aborted) return;
      merge(saved);
      const needed = missing(targets, memory, "price_version");
      for (let i = 0; i < needed.length; i += 48) {
        const batch = needed.slice(i, i + 48);
        const params = new URLSearchParams();
        const entries = new Map<string, Entry<Bar[]>>();
        for (const s of batch) {
          params.append("s", s.symbol);
          entries.set(s.symbol, { version: s.price_version, value: [] });
        }
        const bars: Bar[] = await api("chart?" + params, undefined, signal);
        if (signal.aborted) return;
        for (const bar of bars) entries.get(bar.symbol)?.value.push(bar);
        merge(entries);
        void writeSeries("charts", entries);
      }
    }
    fill().catch(() => {
      if (!signal.aborted) fail(true);
    });
    return () => controller.abort();
  }, [key, enabled, retry]);
  return {
    change,
    failed: enabled && failed,
    retry: () => again((x) => x + 1),
    bars: (s: Stock) => cache.current.get(s.symbol)?.value ?? [],
  };
}
