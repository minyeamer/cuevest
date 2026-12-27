import { useState } from "react";
import { Select, CloseButton } from "../../shared/ui/Controls";
import { fmt } from "../../shared/format";
import {
  rule,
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
                : fmt(v)}
          </small>
        );
      })}
    </>
  );
}
export function Screener({ m }: { m: Model }) {
  const { rules, update, any } = m;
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
          onChange={(e) => update([...rules, rule(e.target.value)])}
        >
          <option disabled value="">
            ＋ 지표 검색 및 추가
          </option>
          {Object.entries(sections).flatMap(([section, items]) =>
            Object.entries(items).map(([k, v]) => (
              <option key={k} value={k}>
                {v} · {section}
              </option>
            )),
          )}
        </Select>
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
        const number = (key: "a" | "b") => (
          <input
            type="number"
            step="any"
            aria-label={key === "a" ? "기준값" : "상한값"}
            placeholder={key === "a" ? "기준값" : "상한값"}
            value={r[key]}
            onChange={(e) => patch({ [key]: e.target.value })}
          />
        );
        const count = [...m.values.values()].filter((v) => v[i] != null).length;
        return (
          <div key={i} className="row criterion">
            <Select
              aria-label={"지표 " + (i + 1)}
              value={r.key}
              onChange={(e) => patch(rule(e.target.value))}
            >
              {Object.entries(labels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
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
                {r.op !== "available" && number("a")}
                {bounds(r) && <>~ {number("b")}</>}
              </>
            )}
            {!valid(r) ? (
              <small role="alert">
                기간 1~252일, 단기 &lt; 장기, 수치 범위를 확인하세요.
              </small>
            ) : (
              !m.loading && (
                <small>
                  {cross(r.key) ? "발생" : "값 있음"} {count}종목
                </small>
              )
            )}
            <span className="spacer" />
            <button onClick={() => m.rankBy(i)} aria-pressed={m.rank === i}>
              정렬 {m.rank === i ? (m.ascending ? "↑" : "↓") : "↕"}
            </button>
            <CloseButton
              aria-label={labels[r.key] + " 조건 삭제"}
              onClick={() => update(rules.filter((_, j) => i !== j))}
            />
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
        여부입니다. 값이 없으면 해당 조건을 충족하지 않습니다.
      </small>
      <small>
        Finnhub 재무 지표 {m.count}종목 수집 · 기본 최근 12개월, 재무상태표는
        최근 분기 기준입니다. 수집 후 7일이 지난 값은 제외합니다.
      </small>
    </div>
  );
}
