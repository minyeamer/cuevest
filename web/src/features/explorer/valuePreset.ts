import { formulaRule } from "./indicators.ts";
import { rule, type Rule } from "./screening.ts";

export function valueRules(): Rule[] {
  return [
    {
      ...formulaRule({
        name: "반도체 상관 60일",
        source: 'CORR_INDUSTRY("Semiconductors", 60)',
      }),
      op: "between",
      a: "-0.1",
      b: "0.1",
    },
    { ...rule("breakHigh", "-10", "lte"), n: 252 },
    { ...rule("gold"), n: 5, slow: 20, days: 5 },
    { ...rule("spread", "0", "gt"), n: 5, slow: 20 },
  ];
}
