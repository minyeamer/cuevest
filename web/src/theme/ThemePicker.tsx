import { Select } from "../shared/ui/Controls";
import { useEffect, useState } from "react";

const current = () => document.documentElement.dataset.preference ?? "system";

export function ThemePicker() {
  const [theme, setTheme] = useState(current);
  useEffect(() => {
    const sync = () => setTheme(current());
    window.addEventListener("cuevest:theme", sync);
    return () => window.removeEventListener("cuevest:theme", sync);
  }, []);
  return (
    <label className="theme-picker">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="17"
        height="17"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {theme === "system" ? (
          <>
            <rect x="2" y="4" width="20" height="13" rx="2" />
            <path d="M12 17v4m-4 0h8" />
          </>
        ) : theme === "dark" ? (
          <path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
          </>
        )}
      </svg>
      <Select
        aria-label="화면 테마"
        value={theme}
        onChange={(e) =>
          window.dispatchEvent(
            new CustomEvent("cuevest:choose", { detail: e.target.value }),
          )
        }
      >
        <option value="system">시스템 설정</option>
        <option value="light">라이트 모드</option>
        <option value="dark">다크 모드</option>
      </Select>
    </label>
  );
}
