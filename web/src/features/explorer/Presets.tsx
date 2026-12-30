import { discoveryPresets, type DiscoveryPreset } from "./discoveryPresets";
import { useState } from "react";
import { CloseButton } from "../../shared/ui/Controls";
import { valid, type Rule } from "./screening";
import { prepare } from "./indicators";
import { validLayout, type Preferences } from "./columnLayout";
import type { useExplorer } from "./useExplorer";

type Model = ReturnType<typeof useExplorer>;
function snapshot(m: Model, group: number) {
  const { idx, sector, industry, q, focus, mode, sort, asc, screen } = m;
  return {
    idx,
    sector,
    industry,
    q,
    focus,
    group,
    mode,
    sort,
    asc,
    rank: screen.rank,
    ascending: screen.ascending,
    columns: screen.columns.prefs,
  };
}
// Older saved screens only contain rules and their logical operator.
type Preset = {
  name: string;
  rules: Rule[];
  any: boolean;
  view?: ReturnType<typeof snapshot>;
};
const storage = "cuevest:screens:v1";
function read(): Preset[] {
  try {
    const data = JSON.parse(localStorage.getItem(storage) ?? "[]");
    return data.filter(
      (p: Preset) =>
        typeof p?.name === "string" &&
        Array.isArray(p.rules) &&
        p.rules.every((r) => valid(r) && !prepare(r).error) &&
        (!p.view || validLayout(p.view.columns)),
    );
  } catch {
    return [];
  }
}
export function Presets({
  model: m,
  group,
  groupIds,
  pickGroup,
  close,
}: {
  model: Model;
  group: number;
  groupIds: number[];
  pickGroup: (n: number) => void;
  close: () => void;
}) {
  const [saved, list] = useState(read),
    [name, rename] = useState(""),
    [notice, report] = useState("");
  const { screen } = m;
  function persist(next: Preset[], message: string) {
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      list(next);
      rename("");
      report(message);
    } catch {
      report("브라우저에 저장하지 못했습니다.");
    }
  }
  function apply(p: Preset) {
    const v = p.view;
    if (v) {
      const missing = v.group !== 0 && !groupIds.includes(v.group);
      if (missing) {
        report("관심 그룹이 없어 불러올 수 없습니다. 그룹 목록을 확인하세요.");
        return;
      }
      m.compare(v.focus);
      m.choose(v.idx);
      m.chooseSector(v.sector);
      m.sub(v.industry);
      m.search(v.q);
      pickGroup(v.group);
      m.chart(v.mode);
      m.order(v.sort);
      m.direction(v.asc);
      screen.columns.restore(v.columns);
      screen.columns.toggle(false);
    }
    screen.update(p.rules, p.any);
    if (v) {
      screen.sort(v.rank);
      screen.direction(v.ascending);
    }
    report(p.name + " 불러옴");
  }
  function applyDiscovery(preset: DiscoveryPreset) {
    apply({
      name: preset.name,
      rules: preset.rules,
      any: false,
      view: {
        ...snapshot(m, 0),
        idx: "",
        sector: "",
        industry: "",
        q: "",
        focus: "",
        rank: preset.order === "cap" ? null : 0,
        ascending: preset.order === "ascending",
        sort: "cap",
        asc: false,
      },
    });
    m.view(false);
    screen.toggle(true);
    close();
  }
  const duplicate = saved.some((p) => p.name === name.trim());
  return (
    <div className="screener">
      <div className="row">
        <b>탐색 프리셋</b>
        <small>
          기본 프리셋을 선택하면 전체 종목에 조건을 적용합니다. 상세 필터에서
          값을 조정할 수 있습니다.
        </small>
        <span className="spacer" />
        <CloseButton onClick={close} />
      </div>
      <div className="discoveryGrid">
        {Object.entries(discoveryPresets).map(([category, presets]) => (
          <section key={category} aria-label={category}>
            <strong>{category}</strong>
            {presets.map((preset) => (
              <button
                key={preset.name}
                aria-label={preset.name + " 기본 프리셋 불러오기"}
                onClick={() => applyDiscovery(preset)}
              >
                <b>{preset.name}</b>
                <small>{preset.summary}</small>
              </button>
            ))}
          </section>
        ))}
      </div>
      <div className="row">
        <b>내 프리셋</b>
        <small>
          검색, 지수, 업종, 관심 그룹, 경쟁사, 상세 조건과 열 구성·정렬을 이
          브라우저에 저장합니다.
        </small>
      </div>
      <div className="row">
        <input
          aria-label="프리셋 이름"
          placeholder="프리셋 이름"
          maxLength={40}
          value={name}
          onChange={(e) => {
            rename(e.target.value);
            report("");
          }}
        />
        <button
          className="active"
          disabled={!screen.ready || !name.trim() || duplicate}
          onClick={() =>
            persist(
              [
                ...saved,
                {
                  name: name.trim(),
                  rules: screen.rules,
                  any: screen.any,
                  view: snapshot(m, group),
                },
              ],
              "프리셋 저장 완료",
            )
          }
        >
          프리셋 저장
        </button>
        <small role="status">
          {!screen.ready
            ? "상세 조건을 확인하세요."
            : duplicate
              ? "이미 사용하는 이름입니다."
              : notice}
        </small>
      </div>
      {!!saved.length && (
        <div className="row">
          {saved.map((p) => (
            <span className="extraChip" key={p.name}>
              <button
                onClick={() => apply(p)}
                aria-label={p.name + " 불러오기"}
              >
                {p.name} ·{" "}
                {p.view ? "조건 " + p.rules.length + "개" : "기존 필터만"}
              </button>
              <CloseButton
                aria-label={p.name + " 프리셋 삭제"}
                onClick={() => {
                  if (confirm(p.name + " 프리셋을 삭제할까요?"))
                    persist(
                      saved.filter((x) => x !== p),
                      "삭제 완료",
                    );
                }}
              />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
