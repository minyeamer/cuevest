import { useEffect, useRef, useState, useCallback } from "react";
import { api } from "../../shared/api";
import { applyChanges, storedRows, writeTab } from "./screenCache";

export function useQuotes(enabled: boolean) {
  const [rows, set] = useState(() => (enabled ? storedRows() : []));
  const [error, fail] = useState(false);
  const current = useRef(rows);
  const pending = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    pending.current?.abort();
    const request = new AbortController();
    pending.current = request;
    try {
      const known = Object.fromEntries(
        current.current.map((s) => [s.symbol, s.version]),
      );
      const delta = await api("screen/sync", known, request.signal);
      if (request.signal.aborted) return;
      const next = applyChanges(current.current, delta);
      if (next !== current.current) {
        current.current = next;
        set(next);
        writeTab("rows", next);
      }
      fail(false);
    } catch {
      if (!request.signal.aborted) fail(true);
    } finally {
      if (pending.current === request) pending.current = null;
    }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const check = () => {
      if (!document.hidden && !pending.current) void reload();
    };
    const show = (e: PageTransitionEvent) => {
      if (e.persisted) check();
    };
    check();
    const timer = setInterval(check, 60000);
    window.addEventListener("pageshow", show);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pageshow", show);
      document.removeEventListener("visibilitychange", check);
      pending.current?.abort();
      pending.current = null;
    };
  }, [enabled, reload]);
  return { rows, reload, error, fail };
}
