import { useEffect, useRef, useState } from "react";
import { api } from "../../shared/api";
import { resume } from "../../shared/listSession";
import { cachedPage, fetchFeed, rememberPage, type Intent } from "./feedCache";

export function useNewsFeed(
  params: string,
  key: string,
  restoring: boolean,
  refresh: number,
) {
  const [data, set] = useState(() => {
    const saved = cachedPage(key);
    // A quota-limited tab can hold an older prefix than its scroll anchor.
    if (
      restoring &&
      resume?.key &&
      saved?.next &&
      resume.index >= saved.items.length
    )
      return undefined;
    return saved;
  });
  const [loading, wait] = useState(true);
  const [error, fail] = useState(false);
  const [job, run] = useState<{ intent: Intent }>({ intent: "check" });
  const lastRefresh = useRef(refresh);
  const current = useRef(data);
  const target = useRef(restoring && resume?.key ? resume.index + 15 : 0);
  const lastIntent = useRef<Intent>("check");
  const anchor = useRef<{ id: string; top: number } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const cached = current.current;
    const intent = lastRefresh.current !== refresh ? "refresh" : job.intent;
    lastRefresh.current = refresh;
    lastIntent.current = intent;
    wait(true);
    fail(false);
    fetchFeed(
      (query) =>
        api("news?" + params + "&" + query, undefined, controller.signal),
      cached,
      intent,
      target.current,
    )
      .then((next) => {
        if (controller.signal.aborted || cached === next) return;
        if (cached && cached.version !== next.version && scrollY > 0) {
          const top = document.querySelector("header")?.offsetHeight ?? 0;
          const row = Array.from(
            document.querySelectorAll<HTMLElement>("article[data-resume]"),
          ).find((el) => el.getBoundingClientRect().bottom > top);
          if (row?.dataset.resume && row.getBoundingClientRect().top <= top)
            anchor.current = {
              id: row.dataset.resume,
              top: row.getBoundingClientRect().top,
            };
        }
        current.current = next;
        set(next);
        rememberPage(key, next);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) wait(false);
      });
    return () => controller.abort();
  }, [params, key, job, refresh]);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible" && !loading)
        run({ intent: "check" });
    };
    const show = (event: PageTransitionEvent) => {
      if (event.persisted) check();
    };
    window.addEventListener("pageshow", show);
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, 60000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pageshow", show);
      document.removeEventListener("visibilitychange", check);
    };
  }, [loading]);
  return {
    items: data?.items ?? [],
    cached: !!data,
    end: !data?.next,
    loading,
    error,
    anchor,
    retry: () => run({ intent: lastIntent.current }),
    loadMore:
      !loading && !error && data?.next
        ? () => run({ intent: "more" })
        : undefined,
  };
}
