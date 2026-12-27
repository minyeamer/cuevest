import { CloseButton } from "../../shared/ui/Controls";
import { useState, useEffect } from "react";
import { api } from "../../shared/api";
type StatusData = {
  keys: Record<string, boolean>;
  progress: {
    src: string;
    total: number;
    done: number;
    unavailable: number;
    failed: number;
  }[];
  unmapped: { symbol: string }[];
  jobs: {
    src: string;
    item: string;
    status: string;
    updated: string;
    due: string;
  }[];
  coverage: { src: string; min: string; max: string; symbols: number }[];
};
export function Status() {
  const [visible, show] = useState(false),
    [v, set] = useState<StatusData>(),
    [sent, mark] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const load = () => api("status").then(set);
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [visible]);
  return (
    <>
      <button
        onClick={() => {
          show(true);
          mark(false);
        }}
      >
        수집 상태
      </button>
      {visible && (
        <section className="mask" onClick={() => show(false)}>
          <aside onClick={(e) => e.stopPropagation()}>
            <CloseButton className="close" onClick={() => show(false)} />
            <h2>수집 상태</h2>
            <h3>데이터 연결</h3>
            {Object.entries(v?.keys ?? {}).map(([k, value]) => (
              <article key={k}>
                {k}　
                <em className={value ? "ok" : ""}>
                  {value ? "설정됨" : "미설정"}
                </em>
              </article>
            ))}
            <p>
              로컬 .env에 시세 키와 SEC 연락처 등을 설정한 뒤 Docker Compose를
              다시 실행하세요. 키 설정 여부와 실제 수집 결과는 다를 수 있습니다.
            </p>
            <h3>대상별 수집 진행률</h3>
            {v?.progress.map(({ src, total, done, failed, unavailable }) => (
              <article key={src}>
                <div className="row">
                  <b>{src}</b>
                  <span className="spacer" />
                  {done} / {total} {src.startsWith("SEC") ? "기업" : "종목"}
                  {unavailable > 0 && <em>미제공 {unavailable}</em>}
                  {failed > 0 && <em className="failed">실패 {failed}</em>}
                </div>
                <progress value={done} max={total} aria-label={src} />
              </article>
            ))}
            <small>
              최근 요청이 성공한 대상 기준입니다. Alpaca에는 비교용 SPY가
              포함됩니다.
            </small>
            {!!v?.unmapped.length && (
              <p>
                SEC 기업 번호 미확인 ·{" "}
                {v.unmapped.map((x) => x.symbol).join(", ")}
              </p>
            )}
            <h3>일봉 보유 구간</h3>
            {v?.coverage.length
              ? v.coverage.map((c) => (
                  <article key={c.src}>
                    {c.src} · {c.symbols}종목　{c.min} ~ {c.max}
                  </article>
                ))
              : "수집된 일봉 없음"}
            <GapCheck enabled={!!v?.keys.ALPACA_KEY} />
            <h3>최근 작업과 실패 내역</h3>
            <button
              disabled={sent}
              onClick={async () => {
                await api("retry", {});
                mark(true);
              }}
            >
              {sent ? "재시도 요청됨" : "실패 작업 재시도"}
            </button>
            {v?.jobs.map((j) => (
              <article key={j.src + j.item}>
                <b>
                  {j.src} · {j.item}
                </b>
                <em
                  className={
                    j.status === "완료"
                      ? "ok"
                      : j.status.startsWith("미제공")
                        ? ""
                        : "failed"
                  }
                >
                  {j.status}
                </em>
                <br />
                <small>
                  실행 {new Date(j.updated).toLocaleString()} · 다음 예정{" "}
                  {new Date(j.due).toLocaleString()}
                </small>
              </article>
            ))}
          </aside>
        </section>
      )}
    </>
  );
}

type Audit = {
  gaps: { symbol: string; first: string; last: string; count: number }[];
  absent: { symbol: string }[];
  expired: { src: string; item: string }[];
  news: { symbol: string; first_day: string; last_day: string }[];
};
function GapCheck({ enabled }: { enabled: boolean }) {
  const [report, set] = useState<Audit>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(false),
    [queued, queue] = useState<string[]>([]);
  async function run(symbol?: string) {
    wait(true);
    fail(false);
    try {
      if (symbol) {
        await api("gaps/" + symbol, {});
        queue((prev) => [...prev, symbol]);
      } else {
        set(await api("gaps"));
        queue([]);
      }
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <h3>과거 데이터 누락 점검</h3>
      <button disabled={busy} onClick={() => run()}>
        {busy ? "처리 중…" : "누락 구간 검사"}
      </button>
      {error && <p role="alert">요청을 처리하지 못했습니다.</p>}
      {report && (
        <>
          <p>
            Alpaca 일봉 누락 후보 {report.gaps.length}구간 · 일봉 없음{" "}
            {report.absent.length}종목
          </p>
          <small>
            첫 일봉부터 미국 동부 20시가 지난 거래일까지 검사합니다. 거래 정지나
            티커 변경도 포함될 수 있습니다. 재조회는 백그라운드에서 진행됩니다.
          </small>
          {report.absent.length > 0 && (
            <details>
              <summary>일봉 없는 종목</summary>
              {report.absent.map((g) => g.symbol).join(", ")}
            </details>
          )}
          {report.gaps.map((g) => (
            <article key={g.symbol + g.first}>
              <b>{g.symbol}</b> · {g.first} ~ {g.last} ({g.count}일){" "}
              <button
                disabled={!enabled || busy || queued.includes(g.symbol)}
                onClick={() => run(g.symbol)}
              >
                {queued.includes(g.symbol) ? "요청됨" : "전체 기간 재조회"}
              </button>
            </article>
          ))}
          <p>
            조회 기한이 지난 기록 {report.expired.length + report.news.length}건
          </p>
          <small>
            Massive 2년 범위를 벗어난 미완료 작업과 Finnhub의 365일 조회 범위를
            벗어난 수집 중단 기록입니다. 기사 수 제한에 따른 누락은 판별할 수
            없습니다.
          </small>
          {report.expired.map((g) => (
            <article key={g.src + g.item}>
              {g.src} · {g.item}
            </article>
          ))}
          {report.news.map((g) => (
            <article key={g.symbol + g.first_day}>
              Finnhub · {g.symbol} · {g.first_day} ~ {g.last_day}
            </article>
          ))}
        </>
      )}
    </>
  );
}
