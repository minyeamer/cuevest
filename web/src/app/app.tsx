import { usePortfolioBenchmark } from "../features/portfolio/usePortfolio";
import { useTabState } from "../shared/listSession";
import { Navigation, path, query } from "./Navigation";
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
  const home = path === "/";
  const portfolio = path === "/portfolio";
  const news = path === "/news";
  const [journal, review] = useState<{
    symbol: string;
    noteId?: number;
  } | null>(null);
  const [noteId, readNote] = useState<number>();

  const [lists, setLists] = useTabState<Watch[]>("/", "watchlists", []),
    [group, setGroup] = useTabState(
      news ? "/news" : "/",
      "group",
      Number(query.get("group")) || 0,
    ),
    [manager, manage] = useState<string | null>(null);
  const watch = lists.find((g) => g.id === group);

  const needsQuotes = path !== "/settings" && path !== "/economy";
  const [needsPortfolio, requestPortfolio] = useState(false);
  const benchmark = usePortfolioBenchmark(home && needsPortfolio && !journal);
  const explorer = useExplorer(
    watch,
    { lists, requestPortfolio, ...benchmark },
    home ? "screen" : needsQuotes ? "quotes" : "off",
  );
  const {
    rows,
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
    if (!home) {
      location.assign(symbol ? "/?symbol=" + encodeURIComponent(symbol) : "/");
      return;
    }
    explorer.focusOn(symbol);
  }
  async function refreshLists() {
    const data: Watch[] = await api("watchlists");
    setLists(data);
    setGroup((id) => (data.some((g) => g.id === id) ? id : 0));
  }
  useEffect(() => {
    if (home && query.get("symbol")) explorer.focusOn(query.get("symbol")!);
    if (needsQuotes) refreshLists().catch(() => fail(true));
  }, []);
  function pickGroup(id: number) {
    setGroup(id);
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
      <Navigation group={group} focus={focus} />
      <main>
        {path === "/settings" && (
          <div className="settingsPage">
            <h1>설정</h1>
            <div className="row appearance">
              <h2>화면 테마</h2>
              <ThemePicker />
            </div>
            <Status />
          </div>
        )}
        {path === "/notes" && (
          <Notebook
            page
            symbol=""
            rows={rows}
            journal={(symbol, noteId) => review({ symbol, noteId })}
          />
        )}
        {path === "/journal" && (
          <Journal
            page
            rows={rows}
            symbol=""
            openNote={(symbol, id) => {
              readNote(id);
              notebook(symbol);
            }}
          />
        )}
        {(path === "/calendar" || path === "/economy") && (
          <Calendar
            page
            lists={lists}
            initialGroup={group}
            economic={path === "/economy"}
            symbol={path === "/calendar" ? (query.get("symbol") ?? "") : ""}
            open={(s) => open(s)}
          />
        )}
        {path === "/watchlists" && (
          <Watchlists
            page
            lists={lists}
            rows={rows}
            stock=""
            refresh={async () => {
              await refreshLists();
              await reload();
            }}
            apply={(id) => location.assign("/?group=" + id)}
          />
        )}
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
              if (!home) {
                location.assign("/?group=" + id);
                return;
              }
              focusOn("");
              pickGroup(id);
              manage(null);
            }}
          />
        )}
        {home && focus && (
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
            groupRevision={watch?.revision}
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
        ) : home ? (
          <Explorer
            groupPicker={
              <GroupSelect lists={lists} id={group} onChange={pickGroup} />
            }
            groupIds={lists.map((x) => x.id)}
            model={explorer}
            group={group}
            pickGroup={pickGroup}
          />
        ) : null}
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

import "./navigation.css";
