import { useEffect, useState, useCallback } from "react";
import { api } from "../../shared/api";
import { peek, syncDetail, type Section } from "./detailCache";

type Versions = Record<Section, string>;
export function useDetailSync(symbol: string, revision: string) {
  const [versions, setVersions] = useState<Versions | null>();
  const [tick, bump] = useState(0);
  const refresh = useCallback(() => bump((n) => n + 1), []);
  useEffect(() => {
    let pending: AbortController | undefined;
    async function check() {
      if (pending) return;
      const controller = (pending = new AbortController());
      try {
        const result = await api(
          "detail/" + symbol + "/versions",
          undefined,
          controller.signal,
        );
        if (!controller.signal.aborted) setVersions(result);
      } catch {
        if (!controller.signal.aborted) setVersions(null);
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
  }, [symbol, revision, tick]);
  return { versions, refresh };
}
export type DetailSync = ReturnType<typeof useDetailSync>;

export function useResource<T>(
  { versions }: DetailSync,
  key: Section,
  path: string,
) {
  const [state, set] = useState(() => ({
    path,
    data: peek<T>(path)?.value,
    error: false,
  }));
  useEffect(() => {
    const controller = new AbortController();
    const stamp = versions === null ? null : versions?.[key];
    syncDetail<T>(
      path,
      stamp,
      controller.signal,
      () => api(path, undefined, controller.signal),
      (data) =>
        set((prev) =>
          prev.path === path && prev.data === data && !prev.error
            ? prev
            : { path, data, error: false },
        ),
    ).catch(() => {
      if (!controller.signal.aborted)
        set({ path, data: peek<T>(path)?.value, error: true });
    });
    return () => controller.abort();
  }, [path, key, versions]);
  return state.path === path
    ? state
    : { path, data: peek<T>(path)?.value, error: false };
}
