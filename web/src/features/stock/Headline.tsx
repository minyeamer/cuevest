import { useState } from "react";
import { api } from "../../shared/api";
import type { Entry } from "./Events";

const translated = new Map<string, string>();
export function Headline({ item }: { item: Entry }) {
  const [ko, set] = useState(() => translated.get(item.title));
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  async function translate() {
    wait(true);
    fail(false);
    try {
      const text =
        translated.get(item.title) ??
        (await api("events/translate", { id: item.id }));
      translated.set(item.title, text);
      set(text);
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="headline">{ko || item.title}</div>
      {ko && (
        <details className="original">
          <summary>영어 원제</summary>
          {item.title}
        </details>
      )}
      {!ko && item.src === "Finnhub" && !item.edited && (
        <div className="translateAction">
          <button disabled={busy} onClick={translate}>
            {busy ? "번역 중…" : error ? "번역 재시도" : "한국어 번역"}
          </button>
          <small>
            {error
              ? "번역을 불러오지 못했습니다."
              : "Google 번역에 제목만 전송"}
          </small>
        </div>
      )}
    </>
  );
}
