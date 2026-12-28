import type { Report } from "./types";

type Section = Exclude<keyof Report, "today">;
type Versions = Record<Section, string>;
export type Snapshot = Report & { versions: Versions };
type Delta = Partial<Report> & Pick<Snapshot, "today" | "versions">;
const sections: Section[] = [
  "cash",
  "history",
  "rates",
  "symbols",
  "stats",
  "positions",
];

export function mergeReport(
  previous: Snapshot | undefined,
  delta: Delta,
): Snapshot {
  let changed = previous?.today !== delta.today;
  for (const key of sections) {
    const version = delta.versions[key];
    if (!version) throw Error("Missing revision");
    if (previous?.versions[key] !== version) {
      if (!Array.isArray(delta[key]))
        throw Error("Incomplete portfolio response");
      changed = true;
    }
  }
  if (previous && !changed) return previous;
  return { ...previous, ...delta } as Snapshot;
}

export type Filters = {
  symbol: string;
  from: string;
  to: string;
  bucket: string;
};
export function reportQuery({ symbol, from, to, bucket }: Filters) {
  const invalid = from && to && from > to;
  return new URLSearchParams({
    sync: "1",
    s: symbol,
    from: invalid ? "" : from,
    to: invalid ? "" : to,
    bucket,
  }).toString();
}
