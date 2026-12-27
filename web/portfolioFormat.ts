export type Value = number | null | undefined;
export const usd = (v: Value) =>
  v == null
    ? "—"
    : v.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: Math.abs(v) < 1 ? 8 : 2,
      });
export const percent = (v: Value) => (v == null ? "—" : v.toFixed(2) + "%");
const wonFormat = new Intl.NumberFormat("ko-KR", {
  style: "currency",
  currency: "KRW",
  maximumFractionDigits: 0,
});
export const krw = (v: Value) =>
  v == null ? "—" : wonFormat.format(Math.round(v) || 0);
export const quote = (rate: number) =>
  rate.toLocaleString("ko-KR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }) + "원";
