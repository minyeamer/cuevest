import { Select } from "../../shared/ui/Controls";
import { sectorLabel } from "../../shared/labels";
import {
  expression,
  parseBenchmark,
  correlationPattern,
  type Benchmark,
} from "./correlation";
import type { Stock } from "../../shared/market";

export const correlationChoices = {
  sector: "섹터 상관계수",
  industry: "업종 상관계수",
};
export function defaultSource(field: Benchmark["field"], rows: Stock[]) {
  const preferred =
    field === "sector" ? "Information Technology" : "Semiconductors";
  const group = rows.some((s) => s[field] === preferred)
    ? preferred
    : (rows.find((s) => s[field])?.[field] ?? preferred);
  return expression({ field, group, days: 60 });
}
export function standalone(source: string) {
  const trimmed = source.trim();
  if (correlationPattern.exec(trimmed)?.[0] === trimmed)
    return parseBenchmark(trimmed);
}
export function correlationTitle(b: Benchmark) {
  return (
    (b.field === "sector" ? sectorLabel(b.group) : b.group) +
    " 상관 " +
    b.days +
    "일"
  );
}
export function CorrelationFields({
  benchmark: b,
  rows,
  write,
}: {
  benchmark: Benchmark;
  rows: Stock[];
  write: (source: string) => void;
}) {
  const groups = [
    ...new Set(rows.map((s) => s[b.field]).filter(Boolean)),
  ].sort();
  const label = b.field === "sector" ? "섹터" : "업종";
  return (
    <>
      <Select
        aria-label={"비교 " + label}
        value={b.group}
        onChange={(e) => write(expression({ ...b, group: e.target.value }))}
      >
        {!groups.includes(b.group) && (
          <option value={b.group}>{b.group} (미분류)</option>
        )}
        {groups.map((group) => (
          <option key={group} value={group}>
            {b.field === "sector" ? sectorLabel(group) + " · " + group : group}
          </option>
        ))}
      </Select>
      <label>
        기간
        <input
          type="number"
          aria-label="상관계수 기간"
          min={2}
          max={252}
          value={b.days || ""}
          onChange={(e) => {
            const days = e.target.valueAsNumber;
            if (!e.target.value || (Number.isInteger(days) && days >= 0))
              write(expression({ ...b, days }));
          }}
        />
        거래일
      </label>
    </>
  );
}
export function CorrelationHelp() {
  return (
    <small className="rangeHelp">
      전체 종목에서 본인 기업을 제외한 그룹의 기업별 동일가중 일간 수익률과
      비교합니다. −1은 반대 방향, 0에 가까울수록 선형 관계가 약하고 +1은 같은
      방향입니다. 거래일 누락이나 변동성 부족 시 — 로 표시합니다.
    </small>
  );
}
