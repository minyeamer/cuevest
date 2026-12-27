// Keep roughly two thirds of the requested window available for price action
// after the story. Shift the window back when prices end near publication.
export function chartWindow<T extends { day: string }>(
  bars: T[],
  count: number,
  published?: string,
) {
  if (!published || !bars.length)
    return { bars: bars.slice(-count), anchor: "" };
  const index = bars.findIndex((b) => b.day >= published);
  if (index < 0 || published < bars[0].day)
    return { bars: bars.slice(-count), anchor: "" };
  const start = Math.max(
    0,
    Math.min(index - Math.floor(count / 3), bars.length - count),
  );
  return {
    bars: count ? bars.slice(start, start + count) : bars,
    anchor: bars[index].day,
  };
}
