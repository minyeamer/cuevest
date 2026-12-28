import { useResource, type DetailSync } from "./useDetail";
import { fmt } from "../../shared/format";
type Data = {
  metrics: {
    cap_source: string;
    beta: number;
    cap: number;
    asof: string;
    yield: number;
  }[];
  facts: {
    metric: string;
    period: string;
    started: string;
    val: number;
    unit: string;
    filed: string;
    form: string;
    tag: string;
  }[];
};
export function Finance({ s, sync }: { s: string; sync: DetailSync }) {
  const { data: actions = [], error: actionError } = useResource<
    {
      day: string;
      kind: string;
      details: {
        cash_amount: number;
        currency: string;
        split_from: number;
        split_to: number;
      };
    }[]
  >(sync, "actions", "actions/" + s);
  const { data, error } = useResource<Data>(sync, "finance", "finance/" + s);
  const m = data?.metrics[0];
  return (
    <>
      <h3>기업 지표</h3>
      {(actionError || error) && (
        <p role="alert">
          재무·배당 자료를 갱신하지 못했습니다.{" "}
          <button onClick={sync.refresh}>다시 시도</button>
        </p>
      )}
      <div className="row">
        <em>시총 추정 ($) {fmt(m?.cap)}</em>
        <em>β · SPY {fmt(m?.beta)}</em>
        <em>배당률 추정 (%) {fmt(m?.yield)}</em>
      </div>
      <small>
        {m?.cap_source}{" "}
        {m?.cap_source?.startsWith("SEC") ? "주식 수 기준일" : "시총 조회일"}{" "}
        {m?.asof || "—"} · 252거래일 베타 · 최근 4분기 선언 배당 기준
      </small>
      <details>
        <summary>Massive 분할·배당 내역 ({actions.length})</summary>
        {actions.map((a, i) => (
          <article key={i}>
            {a.day} ·{" "}
            {a.kind === "splits"
              ? "분할 " + a.details.split_from + " → " + a.details.split_to
              : "배당락 " + a.details.cash_amount + " " + a.details.currency}
          </article>
        ))}
      </details>
      <details>
        <summary>SEC 재무 내역 ({data?.facts.length ?? 0})</summary>
        {data?.facts.map((f, i) => (
          <article key={i} title={f.tag}>
            {f.metric}　
            <b>
              {fmt(f.val)} {f.unit}
            </b>
            <br />
            <small>
              {f.started} ~ {f.period}　{f.form} · 공시 {f.filed}
            </small>
          </article>
        ))}
      </details>
    </>
  );
}
