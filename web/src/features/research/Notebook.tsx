import { Select, CloseButton } from "../../shared/ui/Controls";
import { useState, useEffect, useRef } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import { api } from "../../shared/api";
import type { Stock } from "../../shared/market";

type Note = {
  id: number;
  symbol: string;
  title: string;
  content: string;
  updated: string;
  published: string | null;
  revision: number;
};
function Article({ text }: { text: string }) {
  return (
    <div className="prose">
      <Markdown
        remarkPlugins={[gfm]}
        skipHtml
        components={{
          a: ({ href, children }) =>
            href && /^https?:\/\//i.test(href) ? (
              <a href={href} target="_blank" rel="noreferrer">
                {children} ↗
              </a>
            ) : (
              <span>{children}</span>
            ),
          img: ({ src, alt }) =>
            typeof src === "string" &&
            /^\/api\/illustrations\/[a-f0-9-]+$/.test(src) ? (
              <img src={src} alt={alt ?? ""} />
            ) : (
              <small>이미지 업로드 버튼으로 파일을 첨부하세요.</small>
            ),
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}
export function Notebook({
  initialId,
  journal,
  symbol,
  rows,
  close,
  page = false,
}: {
  symbol: string;
  rows: Stock[];
  initialId?: number;
  journal: (symbol: string, id: number) => void;
  close?: () => void;
  page?: boolean;
}) {
  const [s, filter] = useState(symbol),
    [notes, list] = useState<Note[]>([]),
    [note, set] = useState<Note>(),
    [mode, view] = useState("읽기"),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [rev, refresh] = useState(0),
    [q, search] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const editing = mode !== "읽기";
  useEffect(() => {
    let active = true;
    api("notes?s=" + encodeURIComponent(s))
      .then((v) => active && list(v))
      .catch(() => active && fail("목록을 불러오지 못했습니다."));
    return () => {
      active = false;
    };
  }, [s, rev]);
  useEffect(() => {
    if (!editing) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [editing]);
  function leave() {
    return !busy && (!editing || confirm("저장하지 않은 변경을 버릴까요?"));
  }
  async function read(id: number) {
    wait(true);
    try {
      set(await api("notes/" + id));
      view("읽기");
      fail("");
    } catch {
      fail("글을 불러오지 못했습니다.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (initialId) read(initialId);
  }, [initialId]);
  async function save(publish: boolean) {
    if (
      !note?.title.trim() ||
      !note.symbol ||
      (publish && !note.content.trim())
    ) {
      fail("종목과 제목을 입력하세요. 발행하려면 본문도 필요합니다.");
      return;
    }
    wait(true);
    try {
      const id = await api("notes", { ...note, publish });
      refresh((v) => v + 1);
      search("");
      await read(Number(id));
    } catch {
      fail(
        "저장 실패 · 다른 창에서 수정했거나 글이 너무 깁니다. 본문을 복사해 보관하세요.",
      );
    } finally {
      wait(false);
    }
  }
  function insert(prefix: string, suffix: string, defaultText: string) {
    const el = field.current;
    if (!note || !el) return;
    const a = el.selectionStart,
      b = el.selectionEnd,
      t = el.value.slice(a, b) || defaultText;
    set({
      ...note,
      content: el.value.slice(0, a) + prefix + t + suffix + el.value.slice(b),
    });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + prefix.length, a + prefix.length + t.length);
    });
  }
  async function upload(file: File) {
    if (file.size > 5 * 1024 * 1024) {
      fail("5MB 이하 이미지만 첨부할 수 있습니다.");
      return;
    }
    wait(true);
    try {
      const data = await new Promise<string>((ok, bad) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(",")[1]);
        r.onerror = bad;
        r.readAsDataURL(file);
      });
      const url = await api("illustrations", { data });
      insert("\n![", "](" + url + ")\n", "차트 설명");
      fail("");
    } catch {
      fail("PNG, JPEG, GIF 파일을 확인하세요. 최대 5MB, 2,400만 화소입니다.");
    } finally {
      wait(false);
    }
  }
  const stocks = [
    ...new Set(
      [
        ...rows.map((r) => r.symbol),
        ...notes.map((n) => n.symbol),
        symbol,
      ].filter(Boolean),
    ),
  ].sort();
  const results = notes.filter((n) =>
    (n.symbol + " " + n.title).toLowerCase().includes(q.toLowerCase()),
  );
  const dismiss = () => {
    if (leave()) close?.();
  };
  return (
    <div
      className={page ? "featurePage" : "mask workspace"}
      onClick={(e) => {
        if (!page && e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        role={page ? "region" : "dialog"}
        aria-label="분석 노트"
        className="sheet"
      >
        <div className="row">
          <h2>분석 노트</h2>
          <small>내 컴퓨터에만 저장</small>
          <span className="spacer" />
          {!page && <CloseButton disabled={busy} onClick={dismiss} />}
        </div>
        {error && <p role="alert">{error}</p>}
        {!note ? (
          <>
            <div className="row noteTools">
              <Select
                aria-label="노트 종목"
                value={s}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">전체 종목</option>
                {stocks.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
              <input
                type="search"
                placeholder="티커 또는 제목 검색"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              <button
                className="active"
                disabled={busy}
                onClick={() => {
                  fail("");
                  set({
                    symbol: s,
                    id: 0,
                    title: "",
                    content: "",
                    published: null,
                    revision: 0,
                    updated: "",
                  });
                  view("작성");
                }}
              >
                ＋ 새 글
              </button>
            </div>
            {!results.length && (
              <p>
                표시할 글이 없습니다. 투자 근거와 다시 점검할 조건을 기록해
                보세요.
              </p>
            )}
            {results.map((n) => (
              <button
                key={n.id}
                disabled={busy}
                className="noteItem"
                onClick={() => read(n.id)}
              >
                <small>
                  {n.symbol}　·　{n.published ? "발행" : "초안"}　·　
                  {new Date(n.updated).toLocaleDateString()}
                </small>
                <b>{n.title}</b>
              </button>
            ))}
          </>
        ) : (
          <>
            <div className="row noteTools">
              <button
                disabled={busy}
                onClick={() => {
                  if (leave()) {
                    set(undefined);
                    view("읽기");
                    fail("");
                  }
                }}
              >
                ← 목록
              </button>
              {!editing ? (
                <>
                  <b>{note.symbol}</b>
                  <small>
                    {note.published
                      ? "발행 " + new Date(note.published).toLocaleDateString()
                      : "초안"}
                  </small>
                  <span className="spacer" />
                  <button onClick={() => journal(note.symbol, note.id)}>
                    연결된 매매 복기
                  </button>
                  <button onClick={() => view("작성")}>수정</button>
                </>
              ) : (
                <>
                  <Select
                    aria-label="작성 종목"
                    disabled={!!note.id || busy}
                    value={note.symbol}
                    onChange={(e) => set({ ...note, symbol: e.target.value })}
                  >
                    <option value="">종목 선택</option>
                    {stocks.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </Select>
                  <button
                    disabled={busy}
                    onClick={() => view(mode === "작성" ? "미리보기" : "작성")}
                  >
                    {mode === "작성" ? "미리보기" : "작성으로"}
                  </button>
                  <span className="spacer saveBreak" />
                  <button disabled={busy} onClick={() => save(false)}>
                    {note.published ? "초안으로 전환" : "초안 저장"}
                  </button>
                  <button
                    disabled={busy}
                    className="active"
                    onClick={() => save(true)}
                  >
                    {note.published ? "발행글 갱신" : "발행"}
                  </button>
                </>
              )}
            </div>
            {mode === "작성" ? (
              <>
                <input
                  className="noteTitle"
                  placeholder="글 제목"
                  aria-label="글 제목"
                  maxLength={180}
                  disabled={busy}
                  value={note.title}
                  onChange={(e) => set({ ...note, title: e.target.value })}
                />
                <div className="row">
                  <button
                    disabled={busy}
                    onClick={() => insert("## ", "", "소제목")}
                  >
                    H2
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => insert("**", "**", "강조")}
                  >
                    굵게
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => insert("[", "](https://)", "링크 제목")}
                  >
                    링크
                  </button>
                  <label className="fileButton">
                    이미지 첨부
                    <input
                      type="file"
                      disabled={busy}
                      accept="image/png,image/jpeg,image/gif"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) upload(f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <small>Markdown · 이미지 붙여넣기 가능</small>
                </div>
                <textarea
                  ref={field}
                  aria-label="마크다운 본문"
                  placeholder="## 투자 근거"
                  readOnly={busy}
                  value={note.content}
                  onPaste={(e) => {
                    const file = e.clipboardData.files[0];
                    if (file && !busy) {
                      e.preventDefault();
                      upload(file);
                    }
                  }}
                  onChange={(e) => set({ ...note, content: e.target.value })}
                />
              </>
            ) : (
              <>
                <h1>{note.title}</h1>
                <Article text={note.content} />
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
