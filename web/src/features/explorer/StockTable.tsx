import { resume, useResume } from "../../shared/listSession";
import { TableVirtuoso, type TableComponents } from "react-virtuoso";
import { useTableHeader } from "./useTableHeader";
import { useChartWindow } from "./useChartWindow";
import { displayValue } from "./indicators";
import { Measurements } from "./Screener";
import { fmt } from "../../shared/format";
import { sectorLabel, capLabel } from "../../shared/labels";
import { Chart } from "../../shared/chart/Chart";
import type { Stock } from "../../shared/market";
import type { useExplorer } from "./useExplorer";
import { baseColumns, keyOf } from "./columnLayout";

export const indexes: Record<string, string> = {
  SP500: "S&P 500",
  NDX: "Nasdaq-100",
  DJIA: "Dow 30",
};
type Context = { open: (s: string) => void };
const components: TableComponents<Stock, Context> = {
  Table: ({ context, ...props }) => <table {...props} className="stocks" />,
  TableRow: ({ context, item, ...props }) => (
    <tr
      {...props}
      data-resume={item.symbol}
      onClick={() => context.open(item.symbol)}
    />
  ),
  FillerRow: ({ height }) => (
    <tr className="spacerRow" aria-hidden="true" style={{ height }}>
      <td style={{ height, padding: 0, border: 0 }} />
    </tr>
  ),
};
export function StockTable({
  model,
  groupReady,
}: {
  groupReady: boolean;
  model: ReturnType<typeof useExplorer>;
}) {
  const { screen, sort, asc, sorts, sortBy, open, filtered, mode } = model;
  const { columns, columnValues } = screen;
  const list = useResume(
    groupReady && model.peersReady && (!screen.active || !screen.loading),
    filtered.findIndex((s) => s.symbol === resume?.key),
  );
  const viewport = useTableHeader();
  const charts = useChartWindow(filtered, columns.visible.includes("chart"));
  const extra = new Map(columns.extra.map((c) => [keyOf(c), c]));
  const keys = ["symbol", ...columns.visible];
  function heading(k: string) {
    const c = extra.get(k);
    const base = Object.hasOwn(sorts, k) ? (k as keyof typeof sorts) : null;
    const selected = c
      ? screen.rank === c.name
      : screen.rank === null && sort === k;
    const ascending = c ? screen.ascending : asc;
    return (
      <th
        key={k}
        data-col={k}
        className={c ? "metricColumn" : undefined}
        {...(k === "symbol" ? {} : columns.draggable(k))}
        aria-sort={selected ? (ascending ? "ascending" : "descending") : "none"}
      >
        {base || c ? (
          <button
            className="sortButton"
            title={c?.source}
            onClick={() => (c ? screen.rankBy(c.name) : base && sortBy(base))}
          >
            {c?.name ?? sorts[base!]}{" "}
            {selected ? (ascending ? "↑" : "↓") : "↕"}
          </button>
        ) : (
          baseColumns[k as keyof typeof baseColumns]
        )}
      </th>
    );
  }
  function cell(s: Stock, k: string) {
    const props = { "data-col": k };
    switch (k) {
      case "symbol":
        return (
          <td key={k} {...props}>
            <button className="ticker" aria-label={s.symbol + " 상세"}>
              {s.symbol}
            </button>
            <small title={s.name}>{s.name}</small>
            <Measurements m={screen} symbol={s.symbol} />
          </td>
        );
      case "sector":
        return (
          <td key={k} {...props}>
            {sectorLabel(s.sector)}
            <small title={s.industry}>{s.industry}</small>
          </td>
        );
      case "indices":
        return (
          <td key={k} {...props}>
            {s.indices
              ? s.indices
                  .split(",")
                  .map((id) => <em key={id}>{indexes[id]}</em>)
              : "경쟁사"}
          </td>
        );
      case "cap":
        return (
          <td
            key={k}
            {...props}
            data-label="시가총액"
            title={
              s.cap_source ? s.cap_source + " · " + s.cap_date : "시총 미확인"
            }
          >
            {capLabel(s.cap)}
          </td>
        );
      case "c":
        return (
          <td key={k} {...props} data-label="종가">
            {s.c == null ? "—" : "$" + fmt(s.c)}
            <small title={s.day}>
              {s.src} {s.day?.slice(5)}
            </small>
          </td>
        );
      case "change":
        return (
          <td
            key={k}
            {...props}
            className={!s.change ? "muted" : s.change > 0 ? "up" : "down"}
          >
            {s.change == null
              ? "—"
              : (s.change > 0 ? "+" : "") + fmt(s.change) + "%"}
          </td>
        );
      case "v":
        return (
          <td key={k} {...props} data-label="거래량">
            {s.v == null ? "—" : fmt(Math.round(s.v))}
          </td>
        );
      case "chart":
        return (
          <td key={k} {...props}>
            <Chart bars={charts.bars(s)} mode={mode} />
          </td>
        );
      default: {
        const c = extra.get(k)!;
        return (
          <td
            key={k}
            {...props}
            className="metricColumn"
            data-label={c.name}
            title={c.source}
          >
            {displayValue(columnValues.get(c.name)?.get(s.symbol), c)}
          </td>
        );
      }
    }
  }
  return (
    <div ref={viewport} data-list-scroll className="stockViewport">
      {charts.failed && (
        <p role="alert">
          차트 로드 실패 <button onClick={charts.retry}>재시도</button>
        </p>
      )}
      <TableVirtuoso<Stock, Context>
        {...list}
        useWindowScroll
        data={filtered}
        context={{ open }}
        components={components}
        computeItemKey={(_, s) => s.symbol}
        increaseViewportBy={{ top: 420, bottom: 850 }}
        rangeChanged={charts.change}
        fixedHeaderContent={() => <tr>{keys.map(heading)}</tr>}
        itemContent={(_, s) => keys.map((k) => cell(s, k))}
      />
    </div>
  );
}
