import { catalog, compile, type Formula } from "./formula.ts";
import { rule, type Rule } from "./screening.ts";

export const formats = {
  auto: "자동",
  number: "숫자",
  percent: "퍼센트 (%)",
  usd: "달러 ($)",
  multiple: "배수 (×)",
};
export type Display = { format?: keyof typeof formats; digits?: number };
export type Column = Display & { name: string; source: string };
export function formatOf(source: string, display: Display) {
  if (display.format && display.format !== "auto") return display.format;
  const match = /^\s*(\w+)\s*(?:\([\d,\s]+\))?\s*$/.exec(source);
  const metric = catalog.find((x) => x.name === match?.[1].toUpperCase());
  if (metric?.label.includes("%")) return "percent";
  if (metric?.label.includes("($)")) return "usd";
  if (metric?.label.includes("(배)")) return "multiple";
  return "number";
}
export function displayValue(value: number | null | undefined, c: Column) {
  if (value == null || !Number.isFinite(value)) return "—";
  const style = formatOf(c.source, c);
  const digits = c.digits;
  const n = value.toLocaleString("en-US", {
    minimumFractionDigits: digits ?? 0,
    maximumFractionDigits: digits ?? 4,
  });
  return style === "percent"
    ? n + "%"
    : style === "usd"
      ? "$" + n
      : style === "multiple"
        ? n + "×"
        : n;
}
export function formulaRule(column?: Column): Rule {
  return {
    ...rule("formula"),
    formula: column ? { ...column } : { source: "", name: "" },
  };
}
export function prepare(r: Rule): { run?: Formula; error?: string } {
  if (r.key !== "formula") return {};
  try {
    return { run: compile(r.formula?.source ?? "") };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
