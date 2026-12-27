import type { StateSnapshot, VirtuosoHandle } from "react-virtuoso";
import { useLayoutEffect, useState } from "react";

type Page = "/" | "/news";
type Position = {
  snapshot?: StateSnapshot;
  width: number;
  y: number;
  left: number;
  key?: string;
  top: number;
  index: number;
};
const prefix = "cuevest:list:v1:";
const path = location.pathname.replace(/\/$/, "") || "/";
const query = new URLSearchParams(location.search);

export function savedGroup(page: Page) {
  try {
    return sessionStorage.getItem(prefix + page + ":group");
  } catch {
    return null;
  }
}

// An explicit comparison or a newly selected watchlist starts a fresh result set.
const fresh =
  query.has("symbol") ||
  (query.has("group") && query.get("group") !== savedGroup(path as Page));

function read<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return !fresh && raw !== null ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Browsers can disable session storage.
  }
}
export function useTabState<T>(page: Page, field: string, initial: T) {
  const key = prefix + page + ":" + field;
  const state = useState<T>(() =>
    path === page ? read(key, initial) : initial,
  );
  const value = state[0];
  useLayoutEffect(() => {
    if (path !== page) return;
    const save = () => write(key, value);
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [key, page, value]);
  return state;
}

const positionKey = prefix + path + ":position";
export const resume = read<Position | null>(positionKey, null);
type ListHandle = Pick<VirtuosoHandle, "getState" | "scrollToIndex">;
let active: ListHandle | null = null;
function attach(handle: ListHandle | null) {
  active = handle;
}
function anchors() {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-resume]"));
}
const inputs = ["wheel", "touchstart", "pointerdown", "keydown"];
export function useListSession() {
  const [pending, setPending] = useState(!!resume?.y);
  useLayoutEffect(() => {
    if (!pending) return;
    function cancel() {
      consumed = true;
      setPending(false);
    }
    inputs.forEach((type) =>
      window.addEventListener(type, cancel, { passive: true }),
    );
    return () =>
      inputs.forEach((type) => window.removeEventListener(type, cancel));
  }, [pending]);
  useLayoutEffect(() => {
    history.scrollRestoration = "manual";
    function save() {
      if (resume && !consumed && !active) return;
      const top =
        (document.querySelector("header")?.offsetHeight ?? 0) +
        (document.querySelector("thead")?.offsetHeight ?? 0);
      const row = anchors().find(
        (el) => el.getBoundingClientRect().bottom > top,
      );
      const position: Position = {
        width: window.innerWidth,
        y: window.scrollY,
        left: document.querySelector("[data-list-scroll]")?.scrollLeft ?? 0,
        key: row?.dataset.resume,
        top: row?.getBoundingClientRect().top ?? 0,
        index: Number(row?.dataset.ordinal ?? 0),
      };
      active?.getState((snapshot) => {
        position.snapshot = snapshot;
      });
      write(positionKey, position);
    }
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, []);
  return pending;
}

// Restore once per document, even if a filter subsequently remounts the list.
let consumed = false;
export function useResume(ready: boolean, index: number) {
  const [snapshot] = useState(() =>
    !consumed &&
    resume?.y &&
    resume.width === innerWidth &&
    resume.snapshot &&
    resume.snapshot.scrollTop > 0
      ? resume.snapshot
      : undefined,
  );
  useLayoutEffect(() => {
    if (!ready || !resume || consumed) return;
    consumed = true;
    const saved = resume;
    if (!saved.y && !saved.left) return;
    let frame = 0;
    let seek = false;
    let stopped = false;
    const events = [...inputs, "pagehide"];
    const timer = setTimeout(stop, 1800);
    const observer = new ResizeObserver(schedule);
    function stop() {
      stopped = true;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      events.forEach((type) => window.removeEventListener(type, stop));
    }
    function schedule() {
      if (!frame && !stopped) frame = requestAnimationFrame(align);
    }
    function align() {
      frame = 0;
      const scroller =
        document.querySelector<HTMLElement>("[data-list-scroll]");
      if (scroller) scroller.scrollLeft = saved.left;
      const row = anchors().find((el) => el.dataset.resume === saved.key);
      if (!saved.y || index < 0 || !saved.key) {
        window.scrollTo(0, saved.y);
      } else if (row) {
        const dy = row.getBoundingClientRect().top - saved.top;
        if (Math.abs(dy) > 0.5) window.scrollBy(0, dy);
      } else if (!seek && active) {
        seek = true;
        active.scrollToIndex(index);
      }
    }
    events.forEach((type) =>
      window.addEventListener(type, stop, { passive: true }),
    );
    window.addEventListener("scroll", schedule, { passive: true });
    observer.observe(document.body);
    if (!snapshot) window.scrollTo(0, saved.y);
    schedule();
    return stop;
  }, [ready, index, snapshot]);
  return { ref: attach, restoreStateFrom: ready ? snapshot : undefined };
}
