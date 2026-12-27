import { displayValue, formatOf, formulaRule } from "./indicators";
import { Guide } from "./Columns";
import { useState } from "react";
import { Select, CloseButton } from "../../shared/ui/Controls";
import { fmt } from "../../shared/format";
import {
  rule,
  matches,
  valid,
  cross,
  dual,
  period,
  operators,
  bounds,
  labels,
  sections,
  type Rule,
} from "./screening";
import type { useScreening } from "./useScreening";
type Model = ReturnType<typeof useScreening>;
const presets = [
  {
    name: "거래량 급증 · 상승",
    rules: [
      rule("relative", "2", "gte"),
      { ...rule("change", "0", "gt"), n: 1 },
    ],
  },
  { name: "신고가 5% 이내", rules: [rule("high52", "-5", "gte")] },
  {
    name: "골든크로스 · 상승 추세",
    rules: [rule("gold"), rule("ma", "0", "gt")],
  },
  {
    name: "저평가 · 흑자",
    rules: [
      rule("peTTM", "0.01", "between", "15"),
      rule("pb", "0.01", "between", "2"),
      rule("roeTTM", "10", "gte"),
    ],
  },
  {
    name: "성장 · 수익성",
    rules: [
      rule("revenueGrowthTTMYoy", "15", "gte"),
      rule("operatingMarginTTM", "10", "gte"),
    ],
  },
  { name: "과매도", rules: [rule("rsi", "30", "lte")] },
];
const storage = "cuevest:screens:v1";
type Saved = { name: string; rules: Rule[]; any: boolean };
function read(): Saved[] {
  try {
    return JSON.parse(localStorage.getItem(storage) ?? "[]").filter(
      (x: Saved) =>
        typeof x.name === "string" &&
        Array.isArray(x.rules) &&
        x.rules.every(valid),
    );
  } catch {
    return [];
  }
}
function title(r: Rule) {
  if (r.key === "formula")
    return r.formula?.name || r.formula?.source || "커스텀 수식";
  return (
    labels[r.key] +
    (period(r.key) ? " " + r.n + (dual(r.key) ? "/" + r.slow : "") + "일" : "")
  );
}
export function Measurements({ m, symbol }: { m: Model; symbol: string }) {
  return (
    <>
      {m.rules.map((r, i) => {
        const v = m.values.get(symbol)?.[i];
        return (
          <small key={i} className="measurement" data-match={v != null}>
            {title(r)} ·{" "}
            {v == null
              ? "—"
              : cross(r.key)
                ? v === 0
                  ? "당일"
                  : v + "일 전"
                : r.key === "formula" && r.formula
                  ? displayValue(v, r.formula)
                  : fmt(v) + (labels[r.key].includes("%") ? "%" : "")}
          </small>
        );
      })}
    </>
  );
}
export function Screener({ m }: { m: Model }) {
  const { rules, update, any } = m;

  const choices = [
    <option key="formula" value="formula">
      커스텀 수식
    </option>,
    ...m.columns.extra.map((c, i) => (
      <option key={i} value={"col:" + i}>
        열 · {c.name}
      </option>
    )),
  ];
  function fromChoice(key: string) {
    return key === "formula"
      ? formulaRule()
      : key.startsWith("col:")
        ? formulaRule(m.columns.extra[+key.slice(4)])
        : rule(key);
  }

  const [saved, list] = useState(read),
    [name, rename] = useState(""),
    [error, warn] = useState("");
  function persist(next: Saved[]) {
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      list(next);
      rename("");
      warn("");
    } catch {
      warn("브라우저에 저장할 수 없습니다.");
    }
  }
  if (!m.expanded) return null;
  return (
    <div className="screener">
      <div className="row templates">
        <b>빠른 조건</b>
        {presets.map((p) => (
          <button key={p.name} onClick={() => update([...rules, ...p.rules])}>
            + {p.name}
          </button>
        ))}
      </div>
      {!!saved.length && (
        <div className="row">
          <b>저장한 조합</b>
          {saved.map((p, i) => (
            <span className="row" key={p.name}>
              <button onClick={() => update(p.rules, p.any)}>{p.name}</button>
              <CloseButton
                aria-label={p.name + " 삭제"}
                onClick={() => persist(saved.filter((x) => x !== p))}
              />
            </span>
          ))}
        </div>
      )}
      <div className="row">
        <Select
          aria-label="조건 결합"
          value={any ? "or" : "and"}
          onChange={(e) => update(rules, e.target.value === "or")}
        >
          <option value="and">모두 충족 (AND)</option>
          <option value="or">하나 이상 (OR)</option>
        </Select>
        <Select
          aria-label="조건 추가"
          value=""
          onChange={(e) => update([...rules, fromChoice(e.target.value)])}
        >
          <option disabled value="">
            ＋ 지표 검색 및 추가
          </option>
          {choices}
          {Object.entries(sections).flatMap(([section, items]) =>
            Object.entries(items).map(([k, v]) => (
              <option key={k} value={k}>
                {v} · {section}
              </option>
            )),
          )}
        </Select>
        <button onClick={() => update([...rules, formulaRule()])}>
          ＋ 커스텀 수식
        </button>
        {rules.length > 0 && (
          <button onClick={() => update([], false)}>조건 비우기</button>
        )}
      </div>
      {rules.map((r, i) => {
        const patch = (change: Partial<Rule>) =>
          update(rules.map((x, j) => (i === j ? { ...x, ...change } : x)));
        const field = (key: "n" | "slow" | "days", label: string) => (
          <label>
            {label}
            <input
              type="number"
              min={1}
              max={252}
              value={r[key] || ""}
              onChange={(e) => patch({ [key]: +e.target.value })}
            />
            일
          </label>
        );
        const formula = r.key === "formula" ? r.formula : undefined;
        const write = (source: string) =>
          patch({ formula: { name: "", source } });
        const unit = formula
          ? formatOf(formula.source, formula) === "percent"
            ? "%"
            : ""
          : (labels[r.key].match(
              /[(](%|배|주|억 달러|백만 달러|[$])[)]$/,
            )?.[1] ?? "");
        const number = (key: "a" | "b") => (
          <label>
            <input
              type="number"
              step="any"
              aria-label={
                key === "a" ? (bounds(r) ? "하한값" : "기준값") : "상한값"
              }
              placeholder={
                key === "a" ? (bounds(r) ? "하한값" : "기준값") : "상한값"
              }
              value={r[key]}
              onChange={(e) => patch({ [key]: e.target.value })}
            />
            {unit}
            {bounds(r) &&
              (r.op === "between"
                ? key === "a"
                  ? "이상"
                  : "이하"
                : key === "a"
                  ? "미만"
                  : "초과")}
          </label>
        );
        const count = [...m.values.values()].filter((v) =>
          matches(r, v[i]),
        ).length;
        return (
          <div key={i} className="row criterion">
            <Select
              aria-label={"지표 " + (i + 1)}
              value={r.key}
              onChange={(e) => patch(fromChoice(e.target.value))}
            >
              {choices}
              {Object.entries(labels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            {formula && (
              <input
                className="expression"
                value={formula.source}
                onChange={(e) => write(e.target.value)}
                maxLength={240}
                spellCheck={false}
                aria-label={"필터 수식 " + (i + 1)}
                placeholder="MA(12) - MA(26)"
              />
            )}
            {period(r.key) && field("n", dual(r.key) ? "단기" : "기간")}
            {dual(r.key) && field("slow", "장기")}
            {cross(r.key) ? (
              field("days", "최근")
            ) : (
              <>
                <Select
                  aria-label="비교 방식"
                  value={r.op}
                  onChange={(e) => patch({ op: e.target.value as Rule["op"] })}
                >
                  {Object.entries(operators).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
                {r.op !== "all" && r.op !== "available" && number("a")}
                {bounds(r) && (
                  <>
                    {r.op === "between" ? "~" : "또는"} {number("b")}
                  </>
                )}
              </>
            )}
            {m.formulas[i].error ? (
              <small role="alert">{m.formulas[i].error}</small>
            ) : !valid(r) ? (
              <small role="alert">
                기간 1~252일, 단기 &lt; 장기, 수치 범위를 확인하세요.
              </small>
            ) : (
              !m.loading && <small>단독 충족 {count}종목</small>
            )}
            <span className="spacer" />
            <button onClick={() => m.rankBy(i)} aria-pressed={m.rank === i}>
              정렬 {m.rank === i ? (m.ascending ? "↑" : "↓") : "↕"}
            </button>
            <CloseButton
              aria-label={title(r) + " 조건 삭제"}
              onClick={() => update(rules.filter((_, j) => i !== j))}
            />
            {formula && (
              <div className="rangeHelp">
                <small>
                  {formula.name && formula.name + " · "}수식은 독립적으로
                  복사되며 열을 수정하거나 삭제해도 유지됩니다.
                </small>
                <Guide choose={write} />
              </div>
            )}
            {["ma", "ema"].includes(r.key) && valid(r) && (
              <small className="rangeHelp">
                종가가 {r.n}거래일 {r.key === "ema" ? "지수" : ""}이동평균 대비{" "}
                {bounds(r)
                  ? r.op === "between"
                    ? r.a + "% 이상 " + r.b + "% 이하 (양 끝 포함)"
                    : r.a + "% 미만 또는 " + r.b + "% 초과"
                  : r.a && r.op !== "all" && r.op !== "available"
                    ? r.a + "% " + operators[r.op]
                    : "0%이면 평균과 같습니다."}{" "}
                · 음수는 평균 아래, 양수는 평균 위입니다.
              </small>
            )}
          </div>
        );
      })}
      {rules.length > 0 && (
        <div className="row">
          <input
            aria-label="조합 이름"
            placeholder="조합 이름"
            maxLength={40}
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
          <button
            disabled={
              !name.trim() ||
              !m.ready ||
              saved.some((p) => p.name === name.trim())
            }
            onClick={() =>
              persist([...saved, { name: name.trim(), rules, any }])
            }
          >
            이 브라우저에 저장
          </button>
          {error}
        </div>
      )}
      <small>
        최신 수집 종가 기준 · 기간은 거래일, 52주는 최근 364일 장중 고저가
        기준입니다. 평균 거래량은 당일을 제외합니다. 교차는 지정 기간 내 발생
        여부입니다. ‘전체’는 필터링에 사용하지 않습니다. 나머지 조건은 데이터가
        있어야 충족합니다.
      </small>
      <small>
        Finnhub 재무 지표 {m.count}종목 수집 · 기본 최근 12개월, 재무상태표는
        최근 분기 기준입니다. 수집 후 7일이 지난 값은 제외합니다.
      </small>
    </div>
  );
}
