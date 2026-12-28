import { useEffect, useRef, useState } from "react";
import { api } from "../api";

type HeadlineData = { id: number; title: string; src: string; edited: boolean };
const storage = "cuevest:headlines:v1";
function savedTitles(): Map<string, string> {
  try {
    const titles = JSON.parse(sessionStorage.getItem(storage) ?? "[]");
    return new Map(
      titles
        .filter(
          ([title, ko]: unknown[]) =>
            typeof title === "string" && typeof ko === "string",
        )
        .slice(-256),
    );
  } catch {
    return new Map();
  }
}
const titles = savedTitles();
const requests = new Map<string, Promise<string>>();
let queue = Promise.resolve();
function translation(
  item: HeadlineData,
  active: () => boolean,
): Promise<string> {
  const cached = requests.get(item.title);
  if (cached)
    return cached.catch((error) => {
      if (error.message === "inactive" && active())
        return translation(item, active);
      throw error;
    });
  const request = queue.then(async () => {
    if (!active()) throw new Error("inactive");
    const text = (await api("events/translate", { id: item.id })) as string;
    titles.set(item.title, text);
    if (titles.size > 256) titles.delete(titles.keys().next().value!);
    try {
      sessionStorage.setItem(storage, JSON.stringify([...titles]));
    } catch {
      // Translation remains available in memory when storage is full.
    }
    return text;
  });
  queue = request.then(
    () => {},
    () => {
      requests.delete(item.title);
    },
  );
  if (requests.size >= 256) requests.delete(requests.keys().next().value!);
  requests.set(item.title, request);
  return request;
}

export function Headline({
  item,
  onSelect,
}: {
  item: HeadlineData;
  onSelect?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [translated, set] = useState<{ title: string; text: string }>();
  const [error, fail] = useState(false);
  const [retry, again] = useState(0);
  const enabled = item.src === "Finnhub" && !item.edited;
  const ko = enabled
    ? translated?.title === item.title
      ? translated.text
      : titles.get(item.title)
    : "";
  useEffect(() => {
    if (!enabled || ko) return;
    let active = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        translation(item, () => active)
          .then((text) => {
            if (active) set({ title: item.title, text });
          })
          .catch(() => {
            if (active) fail(true);
          });
      },
      { rootMargin: "180px" },
    );
    observer.observe(ref.current!);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [enabled, item.id, item.title, retry, ko]);
  return (
    <>
      <div ref={ref} className="headline">
        {onSelect ? (
          <button
            className="headlineLink"
            onClick={onSelect}
            title="기사 날짜의 차트 보기"
          >
            {ko || item.title}
          </button>
        ) : (
          ko || item.title
        )}
      </div>
      {ko && (
        <details className="original">
          <summary>영어 원제</summary>
          {item.title}
        </details>
      )}
      {enabled && !ko && (
        <div className="translateAction">
          {error && (
            <button
              onClick={() => {
                fail(false);
                again((n) => n + 1);
              }}
            >
              번역 재시도
            </button>
          )}
          <small>
            {error
              ? "번역을 불러오지 못했습니다."
              : "Google 한국어 자동 번역 중…"}
          </small>
        </div>
      )}
    </>
  );
}
