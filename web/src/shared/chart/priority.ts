// Lower indices are painted last, in the same order as the legend.
export function markerPriority(
  items:
    | { trades: { buying: boolean }[]; dates: { peer?: boolean }[] }
    | undefined,
  news: boolean,
  event: boolean,
) {
  const flags = [
    items?.trades.some((t) => t.buying),
    items?.trades.some((t) => !t.buying),
    items?.dates.some((d) => !d.peer),
    items?.dates.some((d) => d.peer),
    news,
    event,
  ];
  return flags.findIndex(Boolean);
}
