import { useResume } from "../../shared/listSession";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Virtuoso } from "react-virtuoso";
import type { Story } from "../../shared/news/story";

export function VirtualFeed({
  items,
  ready,
  restoreIndex,
  render,
  loadMore,
}: {
  ready: boolean;
  restoreIndex: number;
  items: Story[];
  render: (item: Story, ordinal: number) => React.ReactNode;
  loadMore?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLDivElement>(null);
  const [columns, resize] = useState(1);
  const list = useResume(ready, Math.floor(restoreIndex / columns));
  useLayoutEffect(() => {
    const node = container.current!;
    const update = () =>
      resize(Math.max(1, Math.floor((node.clientWidth + 14) / 364)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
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
      {items.length > 0 && (
        <Virtuoso
          {...list}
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
