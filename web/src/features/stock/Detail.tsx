import { Select } from "../../shared/ui/Controls";
import { useDetailSync, useResource } from "./useDetail";
import { useState } from "react";
import { api } from "../../shared/api";
import type { Stock, Bar } from "../../shared/market";
import { fmt } from "../../shared/format";
import { Events } from "./Events";
import { Finance } from "./Finance";
import { History, type ChartLinks } from "./History";
import { publicationTime, newsDay, type Story } from "../../shared/news/story";
import { Headline } from "../../shared/news/Headline";
import { chartWindow } from "./chartWindow";
export function Detail({
  article,
  s,
  reload,
  version,
  openNote,
}: { s: Stock; reload: () => void; article?: Story } & ChartLinks) {
  const sync = useDetailSync(s.symbol, version);
  const { data: bars = [], error: chartFailed } = useResource<Bar[]>(
    sync,
    "chart",
    "chart?full=1&s=" + s.symbol,
  );
  const { data: peers = [], error: peersFailed } = useResource<
    { peer: string }[]
  >(sync, "peers", "peers/" + s.symbol);
  const [count, range] = useState(90),
    [value, input] = useState("");
  const [center, focus] = useState(!!article);
  const published = article && newsDay(article.stamp);
  const chart = chartWindow(bars, count, center ? published : undefined);
  async function peer(peer: string, enabled: boolean) {
    try {
      await api("peers/" + s.symbol, { peer, enabled, name: peer });
      input("");
      sync.refresh();
      reload();
    } catch {
      alert("티커를 확인하세요.");
    }
  }
  return (
    <>
      <small>
        {s.sector} / {s.industry}
      </small>
      <h2>
        {s.symbol} · {s.name}
      </h2>
      <div className="row">
        <b>{s.c ? "$" + fmt(s.c) : "일봉 대기 중"}</b>
        <small>
          {s.day} {s.src}
        </small>
        <Select
          aria-label="차트 기간"
          value={count}
          onChange={(e) => range(+e.target.value)}
        >
          {[30, 90, 252, 0].map((n) => (
            <option key={n} value={n}>
              {n ? n + "거래일" : "전체"}
            </option>
          ))}
        </Select>
        {article && (
          <button onClick={() => focus(!center)}>
            {center ? "최근 일봉 보기" : "기사 날짜로"}
          </button>
        )}
      </div>
      {article && (
        <div className="storyFocus">
          <small>
            선택한 뉴스 · {publicationTime(article.stamp).et} ·{" "}
            {publicationTime(article.stamp).kst}
            {center &&
              bars.length > 0 &&
              (!chart.anchor
                ? published! > bars[bars.length - 1].day
                  ? " · 발표 후 일봉 대기 중"
                  : " · 해당 기간 일봉 없음"
                : chart.anchor !== published
                  ? " → 다음 일봉 " + chart.anchor
                  : "")}
          </small>
          <Headline item={{ ...article, src: "Finnhub" }} />
          {article.link && (
            <a href={article.link} target="_blank" rel="noreferrer">
              원문 ↗
            </a>
          )}
        </div>
      )}
      {(sync.versions === null || chartFailed || peersFailed) && (
        <p role="alert">
          최신 상세 정보를 확인하지 못했습니다. 저장된 내용이 있으면 그대로
          표시합니다. <button onClick={sync.refresh}>다시 시도</button>
        </p>
      )}
      <Events
        s={s.symbol}
        sync={sync}
        chart={(items) => (
          <History
            sync={sync}
            openNote={openNote}
            symbol={s.symbol}
            key={chart.anchor + ":" + count + ":" + center}
            bars={chart.bars}
            latest={bars.at(-1)?.day}
            anchor={chart.anchor}
            article={center ? article : undefined}
            items={items}
          />
        )}
      >
        <h3>주요 경쟁사</h3>
        <div className="row">
          {peers.map(({ peer: p }) => (
            <button title="제외" key={p} onClick={() => peer(p, false)}>
              {p} ×
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            peer(value.trim().toUpperCase(), true);
          }}
        >
          <input
            placeholder="추가할 티커"
            value={value}
            onChange={(e) => input(e.target.value)}
            required
          />
          <button>+ 추가</button>
        </form>
        <Finance sync={sync} s={s.symbol} />
      </Events>
    </>
  );
}
