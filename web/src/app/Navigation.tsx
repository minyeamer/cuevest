import { savedGroup } from "../shared/listSession";
import { useEffect, useState } from "react";
export const pages = {
  "/": "종목 탐색",
  "/news": "기업 뉴스",
  "/portfolio": "포트폴리오",
  "/notes": "분석 노트",
  "/journal": "매매 복기",
  "/calendar": "기업 일정",
  "/economy": "경제 캘린더",
  "/watchlists": "관심 그룹",
  "/settings": "설정",
};
export const path = location.pathname.replace(/\/$/, "") || "/";
export const query = new URLSearchParams(location.search);
export function Navigation({ group, focus }: { group: number; focus: string }) {
  const [expanded, show] = useState(false);
  useEffect(() => {
    document.title = "Cuevest · " + pages[path as keyof typeof pages];
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") show(false);
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  function link(url: string) {
    const params = new URLSearchParams();
    if (
      group &&
      (url === "/calendar" ||
        ((url === "/" || url === "/news") && savedGroup(url) === null))
    )
      params.set("group", String(group));
    if (focus && url === "/calendar") params.set("symbol", focus);
    return url + (params.size ? "?" + params : "");
  }
  return (
    <header
      className={
        path === "/" || path === "/news"
          ? "siteHeader listHeader"
          : "siteHeader"
      }
    >
      <div>
        <a className="brand" href="/" aria-label="Cuevest 홈">
          <span className="mark" aria-hidden="true">
            ⌁
          </span>
          <strong>Cuevest</strong>
        </a>
        <nav
          id="pageLinks"
          aria-label="주 메뉴"
          className={expanded ? "expanded" : ""}
        >
          {Object.entries(pages)
            .filter(([url]) => url !== "/settings")
            .map(([url, name]) => (
              <a
                key={url}
                href={link(url)}
                aria-current={path === url ? "page" : undefined}
              >
                {name}
              </a>
            ))}
        </nav>
        <a
          className="gear"
          href="/settings"
          aria-label="설정"
          title="설정"
          aria-current={path === "/settings" ? "page" : undefined}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M10 2h4l.6 2.6 2.2 1.2 2.5-.8 2 3.5-1.9 1.9v3.2l1.9 1.9-2 3.5-2.5-.8-2.2 1.2L14 22h-4l-.6-2.6-2.2-1.2-2.5.8-2-3.5 1.9-1.9v-3.2L2.7 8.5l2-3.5 2.5.8 2.2-1.2Z" />
            <circle cx="12" cy="12" r="3.5" />
          </svg>
        </a>
        <button
          className="menuToggle"
          aria-label="메뉴"
          aria-controls="pageLinks"
          aria-expanded={expanded}
          onClick={() => show(!expanded)}
        >
          <svg
            width="23"
            height="23"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path
              d={expanded ? "M5 5l14 14M19 5L5 19" : "M3 5h18M3 12h18M3 19h18"}
            />
          </svg>
        </button>
      </div>
    </header>
  );
}
