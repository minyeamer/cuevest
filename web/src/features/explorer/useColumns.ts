import { useTabState } from "../../shared/listSession";
import { useMemo, useState } from "react";
import { compile } from "./formula";
import type { Stock } from "../../shared/market";
import type { History } from "./screening";

import type { Column } from "./indicators";
import {
  layout,
  move,
  validLayout,
  keyOf,
  type Preferences,
} from "./columnLayout";
import type { DragEvent } from "react";
const storage = "cuevest:columns:v1";
const defaults: Preferences = { hidden: [], extra: [] };
function read(): Preferences {
  try {
    const p: Preferences = JSON.parse(localStorage.getItem(storage) ?? "null");
    return validLayout(p) ? p : defaults;
  } catch {
    return defaults;
  }
}
export function useColumns() {
  const [prefs, set] = useState(read),
    [open, toggle] = useTabState("/", "open", false),
    [error, warn] = useState("");
  function save(next: Preferences) {
    set(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      warn("");
    } catch {
      warn("열 설정을 이 브라우저에 저장하지 못했습니다.");
    }
  }
  const compiled = useMemo(
    () => prefs.extra.map((c) => ({ ...c, run: compile(c.source) })),
    [prefs.extra],
  );
  const order = layout(prefs);
  const visible = order.filter((k) => !prefs.hidden.includes(k));
  const [drag, start] = useState(""),
    [over, hover] = useState("");
  function reorder(from: string, to: string) {
    save({ ...prefs, order: move(order, from, to) });
  }
  function stop() {
    start("");
    hover("");
  }
  function draggable(key: string) {
    return {
      draggable: true,
      "data-drop": over === key && key !== drag,
      onDragStart: (e: DragEvent) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", key);
        start(key);
      },
      onDragOver: (e: DragEvent) => {
        if (drag) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          hover(key);
        }
      },
      onDrop: (e: DragEvent) => {
        if (drag) {
          e.preventDefault();
          reorder(drag, key);
        }
        stop();
      },
      onDragEnd: stop,
    };
  }
  return {
    prefs,
    restore: save,
    visible,
    draggable,
    reorder,
    ...prefs,
    open,
    toggle,
    error,
    compiled,
    hide: (key: string) =>
      save({
        ...prefs,
        hidden: prefs.hidden.includes(key)
          ? prefs.hidden.filter((x) => x !== key)
          : [...prefs.hidden, key],
      }),
    replace: (extra: Column[]) => {
      const renamed = extra.length === prefs.extra.length;
      const next = order.map((k) => {
        const i = prefs.extra.findIndex((c) => keyOf(c) === k);
        return renamed && i >= 0 ? keyOf(extra[i]) : k;
      });
      save({
        ...prefs,
        extra,
        order: layout({ ...prefs, extra, order: next }),
      });
    },
    reset: () => save(defaults),
  };
}
export function useColumnValues(
  columns: ReturnType<typeof useColumns>,
  rows: Stock[],
  data?: History[],
) {
  return useMemo(() => {
    const lookup = new Map(data?.map((d) => [d.symbol, d]));
    return new Map(
      columns.compiled.map((c) => [
        c.name,
        new Map(rows.map((s) => [s.symbol, c.run(s, lookup.get(s.symbol))])),
      ]),
    );
  }, [data, rows, columns.compiled]);
}
