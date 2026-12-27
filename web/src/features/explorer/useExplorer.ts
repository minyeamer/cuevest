import { useScreening } from "./useScreening";
import { useState, useEffect } from "react";
import { api } from "../../shared/api";
import type { Stock, Bar } from "../../shared/market";
import { sectorLabel } from "../../shared/labels";
export function useExplorer(portfolio: boolean, watch?: { symbols: string[] }) {
  const [focus, compare] = useState(""),
    [peers, updatePeers] = useState<string[]>([]);
  function focusOn(symbol: string) {
    screen.update([], false);
    compare(symbol);
    updatePeers([]);
    choose("");
    chooseSector("");
    search("");
    open("");
    view(false);
    go(0);
    window.scrollTo(0, 0);
  }
  const [rows, set] = useState<Stock[]>([]),
    [q, search] = useState(""),
    [sector, filter] = useState(""),
    [idx, choose] = useState(""),
    [sort, order] = useState<"cap" | "change" | "symbol" | "v" | "c">("cap"),
    [asc, direction] = useState(false),
    [industry, sub] = useState(""),
    [map, view] = useState(false),
    [mode, chart] = useState("스파크"),
    [page, go] = useState(0),
    [selected, open] = useState(""),
    [bars, draw] = useState<Bar[]>([]),
    [error, fail] = useState(false);
  const screen = useScreening(rows, go);
  const reload = () =>
    api("screen")
      .then((data) => {
        set(data);
        fail(false);
      })
      .catch(() => fail(true));
  useEffect(() => {
    reload();
    const t = setInterval(reload, 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!focus) return;
    let live = true;
    api("peers/" + focus)
      .then((data) => {
        if (live) updatePeers(data.map((p: { peer: string }) => p.peer));
      })
      .catch(() => live && fail(true));
    return () => {
      live = false;
    };
  }, [focus, rows]);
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
  const pageCount = Math.max(1, Math.ceil(filtered.length / 25)),
    current = Math.min(page, pageCount - 1);
  const visible = filtered.slice(current * 25, current * 25 + 25);
  const params =
    portfolio || map ? "" : visible.map((s) => "s=" + s.symbol).join("&");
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
    go(0);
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
    go(0);
  }
  useEffect(() => {
    let active = true;
    if (params)
      api("chart?" + params)
        .then((v) => active && draw(v))
        .catch(() => active && draw([]));
    return () => {
      active = false;
    };
  }, [params, rows]);
  const stock = rows.find((s) => s.symbol === selected);
  return {
    screen,
    rows,
    all,
    q,
    search,
    go,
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
    visible,
    bars,
    current,
    pageCount,
    groups,
    selected,
    stock,
    reload,
    focus,
    peers,
    focusOn,
    compare,
    fail,
  };
}
