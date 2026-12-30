import { Select } from "../../shared/ui/Controls";
import { sectorLabel } from "../../shared/labels";
import {
  expression,
  parseBenchmark,
  correlationPattern,
  type Benchmark,
  type Group,
} from "./correlation";
import type { Stock } from "../../shared/market";

export const correlationChoices = {
  sector: "섹터 상관계수",
  industry: "업종 상관계수",
  stock: "종목 상관계수",
  watchlist: "관심 그룹 상관계수",
  portfolio: "내 포트폴리오 상관계수",
};
export function isCorrelation(key: string): key is Benchmark["field"] {
  return Object.hasOwn(correlationChoices, key);
}
export function defaultSource(
  field: Benchmark["field"],
  rows: Stock[],
  lists: Group[],
) {
  if (field === "portfolio") return "CORR_PORTFOLIO(60)";
  if (field === "stock")
    return expression({
      field,
      group:
        rows.find((s) => s.symbol === "NVDA")?.symbol ??
        rows[0]?.symbol ??
        "NVDA",
      days: 60,
    });
  if (field === "watchlist")
    return expression({ field, group: String(lists[0]?.id ?? 0), days: 60 });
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
export function correlationTitle(b: Benchmark, lists: Group[]) {
  if (b.field === "portfolio") return "내 포트폴리오 상관 " + b.days + "일";
  if (b.field === "watchlist")
    return (
      (lists.find((l) => String(l.id) === b.group)?.name ?? "관심 그룹") +
      " 상관 " +
      b.days +
      "일"
    );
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
  lists,
  write,
}: {
  benchmark: Benchmark;
  rows: Stock[];
  lists: Group[];
  write: (source: string) => void;
}) {
  const { field, group } = b;
  const options = new Map<string, string>();
  if (field === "watchlist") {
    for (const list of lists)
      options.set(
        String(list.id),
        list.name + " · " + list.symbols.length + "종목",
      );
  } else if (field === "stock") {
    for (const s of rows) options.set(s.symbol, s.symbol + " · " + s.name);
  } else if (field !== "portfolio") {
    for (const s of rows) {
      const name = s[field];
      if (name)
        options.set(
          name,
          field === "sector" ? sectorLabel(name) + " · " + name : name,
        );
    }
  }
  const label = correlationChoices[field].replace(" 상관계수", "");
  return (
    <>
      {field === "portfolio" ? (
        <small>USD · 현금 포함 · 입출금 조정</small>
      ) : (
        <Select
          aria-label={"비교 " + label}
          value={group}
          onChange={(e) => write(expression({ ...b, group: e.target.value }))}
        >
          {!options.has(group) && (
            <option value={group} disabled>
              {field === "watchlist"
                ? "관심 그룹을 선택하세요"
                : group + " (미분류)"}
            </option>
          )}
          {[...options]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
        </Select>
      )}
      {field === "watchlist" && !lists.length && (
        <small>관심 그룹 메뉴에서 그룹을 먼저 만들어 주세요.</small>
      )}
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
      종목은 해당 티커, 그룹은 자신을 제외한 기업별 동일가중, 포트폴리오는
      현금을 포함한 달러 기준 일간 수익률로 비교합니다. −1은 반대 방향, 0에
      가까울수록 선형 관계가 약하고 +1은 같은 방향입니다. 거래일 누락이나 변동성
      부족 시 — 로 표시합니다.
    </small>
  );
}
