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
