import { useState, useEffect } from "react";
import { api } from "../../shared/api";
import type { Stock, Bar } from "../../shared/market";
import { fmt } from "../../shared/format";
import { Events } from "./Events";
import { Finance } from "./Finance";
import { History, type ChartLinks } from "./History";
export function Detail({
  s,
  reload,
  version,
  openNote,
}: { s: Stock; reload: () => void } & ChartLinks) {
  const [bars, set] = useState<Bar[]>([]),
    [count, range] = useState(90),
    [peers, update] = useState<string[]>([]),
    [value, input] = useState("");
  const load = () =>
    api("peers/" + s.symbol).then((rows) =>
      update(rows.map((r: { peer: string }) => r.peer)),
    );
  useEffect(() => {
    load();
    api("chart?full=1&s=" + s.symbol).then(set);
  }, [s.symbol]);
  async function peer(peer: string, enabled: boolean) {
    try {
      await api("peers/" + s.symbol, { peer, enabled, name: peer });
      input("");
      load();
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
        <select
          aria-label="차트 기간"
          value={count}
          onChange={(e) => range(+e.target.value)}
        >
          {[30, 90, 252, 0].map((n) => (
            <option key={n} value={n}>
              {n ? n + "거래일" : "전체"}
            </option>
          ))}
        </select>
      </div>
      <Events
        s={s.symbol}
        key={peers.join(",")}
        chart={(items, revision) => (
          <History
            version={version + "/" + revision}
            openNote={openNote}
            symbol={s.symbol}
            bars={bars.slice(-count)}
            items={items}
          />
        )}
      >
        <h3>주요 경쟁사</h3>
        <div className="row">
          {peers.map((p) => (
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
        <Finance s={s.symbol} />
      </Events>
    </>
  );
}
