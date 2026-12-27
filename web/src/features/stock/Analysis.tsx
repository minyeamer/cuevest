import { useEffect, useState } from "react";
import { api } from "../../shared/api";
import { fmt } from "../../shared/format";
type Row = {
  label: string;
  r1: number;
  r2: number;
  n1: number;
  n2: number;
  total: number;
  excess1: number;
  excess2: number;
  names1: string;
  names2: string;
};
type Result = {
  dates: { Before: string; Open: string; End: string; Same: string };
  rows?: Row[];
  same?: { r: number }[];
};
export function Analysis({ s, id }: { s: string; id: number }) {
  const [n, days] = useState(5),
    [v, set] = useState<Result>();
  useEffect(() => {
    let active = true;
    set(undefined);
    api("analysis/" + s + "/" + id + "?n=" + n).then((x) => active && set(x));
    return () => {
      active = false;
    };
  }, [s, id, n]);
  return (
    <>
      <div className="row">
        {[1, 3, 5, 10, 20].map((i) => (
          <button
            className={i === n ? "active" : ""}
            key={i}
            onClick={() => days(i)}
          >
            {i}일
          </button>
        ))}
        <input
          aria-label="거래일 수"
          type="number"
          min={1}
          max={10000}
          value={n}
          onChange={(e) =>
            days(Math.min(10000, Math.max(1, Math.trunc(+e.target.value))))
          }
        />{" "}
        거래일
      </div>
      {v?.dates.Same && (
        <p>발표 당일 등락 {fmt(v.same?.[0]?.r)}% · 발표 전 움직임 포함</p>
      )}
      {v?.rows ? (
        <>
          <small>
            직전 종가 {v.dates.Before || "미확인"} · 첫 시가 {v.dates.Open} ·
            종료 {v.dates.End}
          </small>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>비교 기준</th>
                  <th>종가 (%)</th>
                  <th>초과 (%p)</th>
                  <th>시가 (%)</th>
                  <th>초과 (%p)</th>
                </tr>
              </thead>
              <tbody>
                {v.rows.map((r) => (
                  <tr key={r.label}>
                    <td>{r.label}</td>
                    <td title={r.names1}>
                      {fmt(r.r1)}
                      <small>
                        {r.n1}/{r.total}
                      </small>
                    </td>
                    <td>{r.label === "종목" ? "—" : fmt(r.excess1)}</td>
                    <td title={r.names2}>
                      {fmt(r.r2)}
                      <small>
                        {r.n2}/{r.total}
                      </small>
                    </td>
                    <td>{r.label === "종목" ? "—" : fmt(r.excess2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small>
            현재 구성 동일 가중 · 유효 종목 수 / 전체 · 값 위에 마우스를 올려
            포함 종목 확인
          </small>
        </>
      ) : (
        <p>{v ? "아직 비교 기간이 끝나지 않았습니다." : "계산 중"}</p>
      )}
    </>
  );
}
