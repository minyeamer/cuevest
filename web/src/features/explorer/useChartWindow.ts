import { useEffect, useRef, useState } from "react";
import type { ListRange } from "react-virtuoso";
import type { Bar, Stock } from "../../shared/market";
import { api } from "../../shared/api";

type Entry = { day: string; bars: Bar[] };
// Quotes are already local. Fetch heavier chart series in bounded batches ahead of the viewport.
export function useChartWindow(rows: Stock[], enabled: boolean) {
  const [range, change] = useState<ListRange>({ startIndex: 0, endIndex: 15 });
  const [cache, set] = useState(new Map<string, Entry>());
  const pending = useRef(new Map<string, AbortController>());
  const [retry, again] = useState(0);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const requests = pending.current;
    return () => {
      for (const request of requests.values()) request.abort();
      requests.clear();
    };
  }, [enabled]);
  // Align prefetches to blocks so a single new row doesn't trigger a request.
  const start = Math.max(0, Math.floor((range.startIndex - 10) / 20) * 20);
  const end = Math.ceil((range.endIndex + 21) / 20) * 20;
  const targets = enabled ? rows.slice(start, end) : [];
  const key = JSON.stringify(targets.map((s) => [s.symbol, s.day]));
  useEffect(() => {
    if (!enabled || failed) return;
    const wanted = new Set(targets.map((s) => s.symbol));
    const requests = pending.current;
    for (const req of new Set(requests.values())) {
      if (![...requests].some(([s, r]) => req === r && wanted.has(s))) {
        req.abort();
        for (const [s, r] of requests) if (r === req) requests.delete(s);
      }
    }
    const missing = targets.filter(
      (s) => cache.get(s.symbol)?.day !== s.day && !requests.has(s.symbol),
    );
    for (let i = 0; i < missing.length; i += 48) {
      const batch = missing.slice(i, i + 48);
      const controller = new AbortController();
      const params = new URLSearchParams();
      for (const s of batch) {
        requests.set(s.symbol, controller);
        params.append("s", s.symbol);
      }
      api("chart?" + params, undefined, controller.signal)
        .then((data: Bar[]) => {
          if (controller.signal.aborted) return;
          const grouped = new Map<string, Bar[]>();
          for (const b of data) {
            if (!grouped.has(b.symbol)) grouped.set(b.symbol, []);
            grouped.get(b.symbol)!.push(b);
          }
          set((old) => {
            const next = new Map(old);
            for (const s of batch) {
              next.delete(s.symbol);
              next.set(s.symbol, {
                day: s.day,
                bars: grouped.get(s.symbol) ?? [],
              });
            }
            for (const symbol of next.keys()) {
              if (next.size <= 180) break;
              if (!wanted.has(symbol)) next.delete(symbol);
            }
            return next;
          });
        })
        .catch(() => {
          if (!controller.signal.aborted) fail(true);
        })
        .finally(() => {
          for (const s of batch)
            if (requests.get(s.symbol) === controller)
              requests.delete(s.symbol);
        });
    }
  }, [key, enabled, retry, failed, cache]);
  return {
    change,
    failed: enabled && failed,
    retry: () => {
      fail(false);
      again((x) => x + 1);
    },
    bars: (s: Stock) => {
      const item = cache.get(s.symbol);
      return item?.day === s.day ? item.bars : [];
    },
  };
}
