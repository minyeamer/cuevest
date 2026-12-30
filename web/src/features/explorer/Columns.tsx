import {
  correlationChoices,
  isCorrelation,
  CorrelationFields,
  CorrelationHelp,
  defaultSource,
  standalone,
  correlationTitle,
} from "./CorrelationFields";
import { formats, type Display } from "./indicators";
import { useState } from "react";
import { Select, CloseButton } from "../../shared/ui/Controls";
import { type useColumns } from "./useColumns";
import { baseColumns } from "./columnLayout";
import { catalog, compile } from "./formula";

const examples = [
  "MA(12) - MA(26)",
  "EMA(12) - EMA(26)",
  "(CLOSE / MA(20) - 1) * 100",
  "PER / ROE",
  'CORR_STOCK("NVDA", 60)',
  "CORR_PORTFOLIO(60)",
  'CORR_INDUSTRY("Semiconductors", 60)',
  'CORR_SECTOR("Health Care", 120)',
];
export function Guide({ choose }: { choose: (s: string) => void }) {
  const [q, search] = useState("");
  return (
    <details className="formulaGuide">
      <summary>수식 가이드 · 지표 {catalog.length}개</summary>
      <div>
        영어 지표 이름은 대소문자를 구분하지 않습니다. 숫자와 사칙연산(+ − * /),
        괄호를 사용하세요. 곱셈과 나눗셈을 먼저 계산합니다. 기간은 1~252거래일
        사이 정수로 입력하세요.
      </div>
      <div>
        MA는 단순이동평균 가격, EMA는 지수이동평균 가격입니다. MA_GAP은 종가의
        이격률입니다. MACD는 EMA(12) − EMA(26)으로 계산합니다. 퍼센트 지표의 5는
        5%입니다.
      </div>
      <div>
        교차 지표는 단기, 장기, 최근 기간 순으로 입력하며 발생 후 거래일 수를
        표시합니다. 당일은 0입니다. 미발생, 데이터 부족, 0으로 나누기는 — 로
        표시합니다.
      </div>
      <div>
        CORR_SECTOR와 CORR_INDUSTRY에는 비교 그룹의 영문명과 기간(2~252거래일)을
        입력하세요. CORR_STOCK은 티커, CORR_WATCHLIST는 그룹 ID를 사용합니다.
        관심 그룹 선택 시 수식이 자동으로 만들어집니다. CORR_PORTFOLIO는 기간만
        입력합니다. <CorrelationHelp />
      </div>
      <b>예시를 누르면 입력 중인 수식을 바꿉니다.</b>
      <div className="row">
        {examples.map((x) => (
          <button key={x} onClick={() => choose(x)}>
            <code>{x}</code>
          </button>
        ))}
      </div>
      <input
        type="search"
        aria-label="가이드 지표 검색"
        placeholder="영문 코드 또는 한글 이름 검색"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <div className="referenceList">
        {catalog
          .filter((x) =>
            (x.example + " " + x.label)
              .toLowerCase()
              .includes(q.trim().toLowerCase()),
          )
          .map((x) => (
            <div key={x.key}>
              <code>{x.example}</code>
              <span>{x.label}</span>
            </div>
          ))}
      </div>
    </details>
  );
}
export function Columns({
  m,
  clearRank,
}: {
  m: ReturnType<typeof useColumns>;
  clearRank: () => void;
}) {
  const [display, style] = useState<Display>({});
  const [name, rename] = useState(""),
    [source, write] = useState(""),
    [editing, edit] = useState("");
  function clear() {
    rename("");
    write("");
    edit("");
    style({});
  }
  const benchmark = standalone(source);
  const title =
    name.trim() ||
    (benchmark ? correlationTitle(benchmark, m.lists) : source.trim());
  let error = "";
  if (source.trim()) {
    try {
      compile(source);
    } catch (e) {
      error = (e as Error).message;
    }
    if (
      m.extra.some((c) => c.name === title && c.name !== editing) ||
      ["기업", ...Object.values(baseColumns)].includes(title)
    )
      error = "같은 이름의 열이 있습니다. 다른 이름을 입력하세요.";
  }
  function submit() {
    if (error || !source.trim()) return;
    const item = { ...display, name: title, source: source.trim() };
    if (editing) clearRank();
    m.replace(
      editing
        ? m.extra.map((c) => (c.name === editing ? item : c))
        : [...m.extra, item],
    );
    clear();
  }
  return (
    <div className="screener columnEditor">
      <div className="row">
        <b>기본 열</b>
        <small>기업 열 고정 · 이 브라우저에 자동 저장</small>
        <span className="spacer" />
        <button
          onClick={() => {
            clearRank();
            m.reset();
            clear();
          }}
        >
          기본 열로 복원
        </button>
        <CloseButton onClick={() => m.toggle(false)} />
      </div>
      <div className="row">
        {Object.entries(baseColumns).map(([k, v]) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={!m.hidden.includes(k)}
              onChange={() => m.hide(k)}
            />
            {v}
          </label>
        ))}
      </div>
      <small>
        열 제목이나 아래 항목을 드래그해 순서를 바꾸세요. 작은 화면에서는
        화살표로도 옮길 수 있습니다.
      </small>
      <div className="row orderStrip">
        {m.visible.map((k, i) => {
          const label = k.startsWith("col:")
            ? k.slice(4)
            : baseColumns[k as keyof typeof baseColumns];
          return (
            <span key={k} {...m.draggable(k)}>
              <button
                disabled={!i}
                aria-label={label + " 왼쪽 이동"}
                onClick={() => m.reorder(k, m.visible[i - 1])}
              >
                ‹
              </button>
              <span>{label}</span>
              <button
                disabled={i === m.visible.length - 1}
                aria-label={label + " 오른쪽 이동"}
                onClick={() => m.reorder(k, m.visible[i + 1])}
              >
                ›
              </button>
            </span>
          );
        })}
      </div>
      {m.extra.length > 0 && (
        <div className="row">
          {m.extra.map((c) => (
            <span key={c.name} className="extraChip">
              <button
                title={c.source + " · 수정"}
                onClick={() => {
                  edit(c.name);
                  const b = standalone(c.source);
                  rename(
                    b && correlationTitle(b, m.lists) === c.name ? "" : c.name,
                  );
                  write(c.source);
                  style({ format: c.format, digits: c.digits });
                }}
              >
                {c.name} ✎
              </button>
              <CloseButton
                aria-label={c.name + " 열 삭제"}
                onClick={() => {
                  if (editing === c.name) clear();
                  clearRank();
                  m.replace(m.extra.filter((x) => x !== c));
                }}
              />
            </span>
          ))}
        </div>
      )}
      <div className="row">
        <b>{editing ? "열 수정" : "지표 열 추가"}</b>
        <small>지표를 고른 뒤 기간을 바꾸거나 수식을 직접 입력하세요.</small>
      </div>
      <div className="row columnInputs">
        <Select
          aria-label="열 지표 선택"
          value=""
          onChange={(e) => {
            const field = e.target.value;
            if (isCorrelation(field)) {
              write(defaultSource(field, m.rows, m.lists));
              rename("");
              return;
            }
            const x = catalog.find((c) => c.key === e.target.value)!;
            write(x.example);
            rename("");
          }}
        >
          <option disabled value="">
            지표 검색
          </option>
          {Object.entries(correlationChoices).map(([field, title]) => (
            <option key={field} value={field}>
              {title}
            </option>
          ))}
          {catalog.map((x) => (
            <option key={x.key} value={x.key}>
              {x.label} · {x.example}
            </option>
          ))}
        </Select>
        {benchmark && (
          <CorrelationFields
            benchmark={benchmark}
            rows={m.rows}
            lists={m.lists}
            write={write}
          />
        )}
        <input
          aria-label="열 이름"
          maxLength={60}
          placeholder="열 이름 (선택)"
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
        <input
          className="expression"
          aria-label="지표 수식"
          maxLength={240}
          placeholder="MA(12) - MA(26)"
          spellCheck={false}
          value={source}
          onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) submit();
          }}
        />
        <Select
          aria-label="표시 형식"
          value={display.format ?? "auto"}
          onChange={(e) =>
            style({ ...display, format: e.target.value as Display["format"] })
          }
        >
          {Object.entries(formats).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select
          aria-label="소수 자릿수"
          value={display.digits ?? ""}
          onChange={(e) =>
            style({
              ...display,
              digits:
                e.target.value === "" ? undefined : Number(e.target.value),
            })
          }
        >
          <option value="">자릿수 자동</option>
          {[0, 1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              소수 {n}자리
            </option>
          ))}
        </Select>
        <button
          className="active"
          disabled={!source.trim() || !!error}
          onClick={submit}
        >
          {editing ? "수정 저장" : "열 추가"}
        </button>
        {editing && <button onClick={clear}>취소</button>}
      </div>
      {benchmark && <CorrelationHelp />}
      {(error || m.error) && <small role="alert">{error || m.error}</small>}
      <small>
        퍼센트 형식은 원래 값에 %만 붙입니다. 비율을 퍼센트로 바꾸려면 수식에 ×
        100을 적용하세요. 예시 (CLOSE / MA(20) - 1) * 100
      </small>
      <Guide choose={write} />
    </div>
  );
}
