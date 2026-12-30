import type { Comparisons } from "./correlation";
import { useQuotes } from "./useQuotes";
import { useTabState } from "../../shared/listSession";
import { useScreening } from "./useScreening";
import { useState, useEffect } from "react";
import { api } from "../../shared/api";
import type { Stock } from "../../shared/market";
import { sectorLabel } from "../../shared/labels";
const emptyRows: Stock[] = [];
export function useExplorer(
  watch: { symbols: string[] } | undefined,
  comparisons: Comparisons,
  loading: "screen" | "quotes" | "off" = "screen",
) {
  const [focus, compare] = useTabState("/", "focus", ""),
    [peers, updatePeers] = useTabState<string[]>("/", "peers", []);
  function focusOn(symbol: string) {
    screen.update([], false);
    compare(symbol);
    updatePeers([]);
    choose("");
    chooseSector("");
    search("");
    open("");
    view(false);
    window.scrollTo(0, 0);
  }
  const {
    rows,
    reload: reloadQuotes,
    error,
    fail,
  } = useQuotes(loading !== "off");
  const [q, search] = useTabState("/", "q", ""),
    [sector, filter] = useTabState("/", "sector", ""),
    [idx, choose] = useTabState("/", "idx", ""),
    [sort, order] = useTabState<"cap" | "change" | "symbol" | "v" | "c">(
      "/",
      "sort",
      "cap",
    ),
    [asc, direction] = useTabState("/", "asc", false),
    [industry, sub] = useTabState("/", "industry", ""),
    [map, view] = useTabState("/", "map", false),
    [mode, chart] = useTabState("/", "mode", "스파크"),
    [selected, open] = useState("");
  const screen = useScreening(
    loading === "screen" ? rows : emptyRows,
    comparisons,
  );
  const [loadedFocus, loaded] = useTabState("/", "loadedFocus", "");
  const [peerRevision, refreshPeers] = useState(0);
  function reload() {
    refreshPeers((n) => n + 1);
    return reloadQuotes();
  }
  useEffect(() => {
    if (!focus) return;
    let live = true;
    api("peers/" + focus)
      .then((data) => {
        if (live) {
          updatePeers(data.map((p: { peer: string }) => p.peer));
          loaded(focus);
        }
      })
      .catch(() => live && fail(true));
    return () => {
      live = false;
    };
  }, [focus, peerRevision]);
  const groups = new Map<string, Stock[]>();
  for (const s of rows) {
    const id = s.cik || s.symbol;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(s);
  }
  const all = [...groups.values()].map((g) => {
    const eligible = g.filter(
      (s) =>
        (!watch || watch.symbols.includes(s.symbol)) &&
        (!focus || s.symbol === focus || peers.includes(s.symbol)),
    );
    const base =
      eligible.find((s) => s.symbol === focus) ??
      eligible.find((s) => s.symbol === q.trim().toUpperCase()) ??
      eligible[0] ??
      g[0];
    return {
      ...base,
      indices: [
        ...new Set(g.flatMap((s) => s.indices.split(",")).filter(Boolean)),
      ].join(","),
    };
  });
  const filtered = all
    .filter(screen.accepts)
    .filter(
      (s) =>
        (!watch || watch.symbols.includes(s.symbol)) &&
        (!focus || s.symbol === focus || peers.includes(s.symbol)) &&
        (!idx || s.indices.split(",").includes(idx)) &&
        (!sector || s.sector === sector) &&
        (!industry || s.industry === industry) &&
        [s.symbol, s.name, s.industry, s.sector, sectorLabel(s.sector)]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
    .sort((a, b) => {
      if (screen.rank !== null)
        return screen.compare(a, b) || a.symbol.localeCompare(b.symbol);
      const av = a[sort],
        bv = b[sort];
      if (av == null || bv == null)
        return (
          Number(av == null) - Number(bv == null) ||
          a.symbol.localeCompare(b.symbol)
        );
      const diff =
        typeof av === "string" ? av.localeCompare(String(bv)) : av - Number(bv);
      return (asc ? diff : -diff) || a.symbol.localeCompare(b.symbol);
    });
  const sectors = [
    ...new Set(rows.map((s) => s.sector).filter(Boolean)),
  ].sort();
  const industries = [
    ...new Set(
      rows
        .filter((s) => !sector || sector === s.sector)
        .map((s) => s.industry)
        .filter(Boolean),
    ),
  ].sort();
  function chooseSector(value: string) {
    filter(value);
    sub("");
  }
  const sorts = {
    cap: "시가총액",
    change: "등락률",
    v: "거래량",
    c: "종가",
    symbol: "기업",
  };
  function sortBy(k: keyof typeof sorts) {
    screen.sort(null);
    direction(k === sort ? !asc : k === "symbol");
    order(k);
  }
  const stock = rows.find((s) => s.symbol === selected);
  return {
    screen,
    rows,
    all,
    q,
    search,
    error,
    map,
    view,
    filtered,
    idx,
    choose,
    sector,
    chooseSector,
    sectors,
    industry,
    sub,
    industries,
    sort,
    sortBy,
    order,
    sorts,
    direction,
    asc,
    mode,
    chart,
    open,

    groups,
    selected,
    stock,
    reload,
    focus,
    peers,
    peersReady: !focus || focus === loadedFocus,
    focusOn,
    compare,
    fail,
  };
}
