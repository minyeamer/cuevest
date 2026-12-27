import { useLayoutEffect, useRef } from "react";

export function useTableHeader() {
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const container = viewport.current!;
    const bar = document.querySelector("header");
    const table = container.querySelector("table")!;
    const head = table.tHead!;
    // Native sticky positioning is scoped to the horizontal scroll container.
    // Keep the original header so widths, drag targets and sorting stay aligned.
    function pin() {
      const { top, height } = table.getBoundingClientRect();
      const offset = Math.max(
        0,
        Math.min((bar?.offsetHeight ?? 0) - top, height - head.offsetHeight),
      );
      head.style.transform = offset ? "translateY(" + offset + "px)" : "";
    }
    pin();
    const observer = new ResizeObserver(pin);
    if (bar) observer.observe(bar);
    observer.observe(table);
    observer.observe(container);
    window.addEventListener("scroll", pin, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", pin);
    };
  }, []);
  return viewport;
}
