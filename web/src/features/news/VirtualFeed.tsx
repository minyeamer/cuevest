import { useResume } from "../../shared/listSession";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";
import type { Story } from "../../shared/news/story";

export function VirtualFeed({
  items,
  ready,
  preserve,
  restoreIndex,
  render,
  loadMore,
}: {
  preserve: React.RefObject<{ id: string; top: number } | null>;
  ready: boolean;
  restoreIndex: number;
  items: Story[];
  render: (item: Story, ordinal: number) => React.ReactNode;
  loadMore?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const handle = useRef<VirtuosoHandle>(null);
  const edge = useRef<HTMLDivElement>(null);
  const [columns, resize] = useState(0);
  const list = useResume(
    ready && columns > 0,
    Math.floor(restoreIndex / (columns || 1)),
  );
  useLayoutEffect(() => {
    const node = container.current!;
    const update = () =>
      resize(Math.max(1, Math.floor((node.clientWidth + 14) / 364)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const saved = preserve.current;
    if (!saved || !columns) return;
    preserve.current = null;
    const index = items.findIndex((item) => String(item.id) === saved.id);
    if (index < 0) return;
    let frame = 0,
      tries = 0;
    function align() {
      if (!saved) return;
      const row = container.current?.querySelector<HTMLElement>(
        `[data-resume="${saved.id}"]`,
      );
      if (row) {
        const dy = row.getBoundingClientRect().top - saved.top;
        if (Math.abs(dy) > 0.5) window.scrollBy(0, dy);
      } else if (!tries)
        handle.current?.scrollToIndex(Math.floor(index / columns));
      if (++tries < 10) frame = requestAnimationFrame(align);
      else stop();
    }
    function stop() {
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("keydown", stop);
    }
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("keydown", stop);
    align();
    return stop;
  }, [items, columns, preserve]);
  useEffect(() => {
    if (!loadMore) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) loadMore();
      },
      { rootMargin: "0px 0px 1400px 0px" },
    );
    observer.observe(edge.current!);
    return () => observer.disconnect();
  }, [loadMore]);
  return (
    <div ref={container} className="feedViewport">
      {columns > 0 && items.length > 0 && (
        <Virtuoso
          {...list}
          ref={(node) => {
            handle.current = node;
            list.ref(node);
          }}
          useWindowScroll
          totalCount={Math.ceil(items.length / columns)}
          increaseViewportBy={{ top: 360, bottom: 640 }}
          defaultItemHeight={255}
          itemContent={(index) => (
            <div
              className="feedGrid"
              style={{
                gridTemplateColumns: `repeat(${columns}, minmax(0,1fr))`,
              }}
            >
              {items
                .slice(index * columns, (index + 1) * columns)
                .map((item, i) => render(item, index * columns + i))}
            </div>
          )}
        />
      )}
      <div ref={edge} aria-hidden="true" className="feedEdge" />
    </div>
  );
}
