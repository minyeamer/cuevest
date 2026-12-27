import { CloseButton } from "../shared/ui/Controls";
import { api } from "../shared/api";
import { Detail } from "../features/stock/Detail";
import { Explorer } from "../features/explorer/Explorer";
import { useExplorer } from "../features/explorer/useExplorer";
import "../styles/style.css";
import "../styles/responsive.css";
import "../styles/workspace.css";
import "../features/research/calendar.css";
import "../features/research/watchlists.css";
import "../features/portfolio/journal.css";
import "../shared/chart/markers.css";
import "../features/portfolio/portfolio.css";
import { ThemePicker } from "../theme/ThemePicker";
import "../shared/news/news.css";
import "../features/news/feed.css";
import type { Story } from "../shared/news/story";
import { News } from "../features/news/News";
import { Status } from "../features/status/Status";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Calendar } from "../features/research/Calendar";
import { Notebook } from "../features/research/Notebook";
import {
  GroupSelect,
  Watchlists,
  type Watch,
} from "../features/research/Watchlists";
import { Journal } from "../features/portfolio/Journal";
import { Portfolio } from "../features/portfolio/Portfolio";
function App() {
  const [view, navigate] = useState<"stocks" | "news" | "portfolio">("stocks");
  const portfolio = view === "portfolio";
  const news = view === "news";

  const [journal, review] = useState<{
    symbol: string;
    noteId?: number;
  } | null>(null);
  const [noteId, readNote] = useState<number>();

  const [lists, setLists] = useState<Watch[]>([]),
    [group, setGroup] = useState(0),
    [manager, manage] = useState<string | null>(null);
  const watch = lists.find((g) => g.id === group);

  const explorer = useExplorer(portfolio || news, watch);
  const {
    rows,
    go,
    fail,
    focus,
    peers,
    groups,
    selected,
    open: selectStock,
    stock,
    reload,
  } = explorer;
  const [article, setArticle] = useState<Story>();
  function open(symbol: string, story?: Story) {
    setArticle(story);
    selectStock(symbol);
  }
  function focusOn(symbol: string) {
    setArticle(undefined);
    navigate("stocks");
    explorer.focusOn(symbol);
  }
  async function refreshLists() {
    const data: Watch[] = await api("watchlists");
    setLists(data);
    setGroup((id) => (data.some((g) => g.id === id) ? id : 0));
  }
  useEffect(() => {
    refreshLists().catch(() => fail(true));
  }, []);
  function pickGroup(id: number) {
    setGroup(id);
    go(0);
  }

  const [calendar, showCalendar] = useState<{
    symbol: string;
    economic: boolean;
  } | null>(null);
  const schedule = (symbol: string, economic = false) =>
    showCalendar({ symbol, economic });
  const [book, notebook] = useState<string | null>(null);
  useEffect(() => {
    if (!selected || book !== null || manager !== null || journal || calendar)
      return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") open("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, book, calendar, manager, journal]);
  return (
    <>
      <header>
        <div>
          <span className="mark">⌁</span>
          <strong>Cuevest</strong>
          <span className="nav">
            {portfolio ? "포트폴리오" : news ? "기업 뉴스" : "종목 탐색"}
          </span>
          <span className="spacer" />
          <small>●　LOCAL</small>
          <ThemePicker />
          <Status />
        </div>
      </header>
      <main>
        <nav className="worknav">
          <button
            className={view === "stocks" ? "active" : ""}
            aria-pressed={view === "stocks"}
            onClick={() => navigate("stocks")}
          >
            종목 탐색
          </button>
          <button
            className={news ? "active" : ""}
            aria-pressed={news}
            onClick={() => navigate("news")}
          >
            기업 뉴스
          </button>
          <button
            className={portfolio ? "active" : ""}
            aria-pressed={portfolio}
            onClick={() => navigate("portfolio")}
          >
            포트폴리오
          </button>
          <button onClick={() => notebook("")}>분석 노트</button>
          <button onClick={() => review({ symbol: "" })}>매매 복기</button>
          <button onClick={() => schedule(focus)}>
            {focus ? focus + " · 경쟁사 일정" : "기업 일정"}
          </button>
          <button onClick={() => schedule("", true)}>경제 캘린더</button>
          {view === "stocks" && (
            <GroupSelect lists={lists} id={group} onChange={pickGroup} />
          )}
          <button onClick={() => manage("")}>★ 관심 그룹</button>
        </nav>
        {manager !== null && (
          <Watchlists
            lists={lists}
            stock={manager}
            rows={rows}
            close={() => manage(null)}
            refresh={async () => {
              await refreshLists();
              await reload();
            }}
            apply={(id) => {
              focusOn("");
              pickGroup(id);
              manage(null);
            }}
          />
        )}
        {view === "stocks" && focus && (
          <div className="row focusbar">
            <b>{focus} · 경쟁사 비교</b>
            <small>{peers.length}개 경쟁 종목</small>
            <span className="spacer" />
            <button onClick={() => focusOn("")}>비교 해제 ×</button>
          </div>
        )}
        {calendar && (
          <Calendar
            {...calendar}
            lists={lists}
            initialGroup={group}
            close={() => showCalendar(null)}
            open={(s) => {
              showCalendar(null);
              open(s);
            }}
          />
        )}
        {journal && (
          <Journal
            {...journal}
            rows={rows}
            close={() => review(null)}
            openNote={(symbol, id) => {
              review(null);
              readNote(id);
              notebook(symbol);
            }}
          />
        )}
        {book !== null && (
          <Notebook
            rows={rows}
            symbol={book}
            initialId={noteId}
            journal={(symbol, id) => {
              notebook(null);
              readNote(undefined);
              review({ symbol, noteId: id });
            }}
            close={() => {
              notebook(null);
              readNote(undefined);
            }}
          />
        )}
        {news ? (
          <News
            key={watch?.revision}
            group={group}
            rows={rows}
            open={open}
            groups={
              <GroupSelect lists={lists} id={group} onChange={pickGroup} />
            }
          />
        ) : portfolio ? (
          <Portfolio
            active={!journal && !book && !stock}
            journal={(symbol) => review({ symbol })}
            open={(s) =>
              rows.some((r) => r.symbol === s) ? open(s) : review({ symbol: s })
            }
          />
        ) : (
          <Explorer
            groupIds={lists.map((x) => x.id)}
            model={explorer}
            group={group}
            pickGroup={pickGroup}
          />
        )}
      </main>
      {stock && (
        <div className="mask" onClick={() => open("")}>
          <aside onClick={(e) => e.stopPropagation()}>
            <CloseButton className="close" onClick={() => open("")} />
            {groups.get(stock.cik || stock.symbol)!.map((s) => (
              <button key={s.symbol} onClick={() => open(s.symbol)}>
                {s.symbol}
              </button>
            ))}
            <div className="row worknav">
              <button onClick={() => manage(stock.symbol)}>★ 관심 그룹</button>
              <button onClick={() => notebook(stock.symbol)}>분석 노트</button>
              <button onClick={() => review({ symbol: stock.symbol })}>
                매매 복기
              </button>
              <button onClick={() => focusOn(stock.symbol)}>
                경쟁사만 함께 보기
              </button>
              <button onClick={() => schedule(stock.symbol)}>
                경쟁사 일정
              </button>
            </div>
            <hr />
            <Detail
              key={selected}
              s={stock}
              article={article}
              reload={reload}
              version={String(!!journal || book !== null)}
              openNote={(id) => {
                readNote(id);
                notebook(stock.symbol);
              }}
            />
          </aside>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
import "../shared/ui/controls.css";
import "../features/explorer/screener.css";
