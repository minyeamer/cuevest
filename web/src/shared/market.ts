export type Stock = {
  version: string;
  price_version: string | null;
  history_version: string;
  cap: number | null;
  cap_source: string | null;
  cap_date: string | null;
  symbol: string;
  name: string;
  cik: string;
  sector: string;
  industry: string;
  indices: string;
  c: number | null;
  change: number | null;
  v: number | null;
  src: string;
  day: string;
};
export type Bar = {
  symbol: string;
  o: number;
  c: number;
  h: number;
  l: number;
  ma: number;
  day: string;
  v: number;
};
