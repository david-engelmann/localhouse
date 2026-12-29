import { useMemo, useState } from "react";
import { Download, ArrowUpDown, Table2, BarChart3, Columns2 } from "lucide-react";
import { EChart } from "./EChart";
import type { QueryResult } from "../engine/duckdbEngine";
import { getChartPalette, type ThemeMode } from "../lib/theme";

interface ResultGridAndChartProps {
  result: QueryResult | null;
  theme: ThemeMode;
  error?: string | null;
  defaultView?: "split" | "table" | "chart";
}

type ChartKind = "bar" | "hbar" | "line" | "scatter";

function isNumericValue(v: unknown): boolean {
  return typeof v === "number" && Number.isFinite(v);
}

function formatCell(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number") {
    if (Number.isInteger(v)) return v.toLocaleString("en-US");
    return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) {
    return v.slice(11, 19) + "Z";
  }
  return String(v);
}

function shortType(t: string): string {
  const u = t.toUpperCase();
  if (u.includes("INT")) return "INT";
  if (u.includes("FLOAT") || u.includes("DOUBLE") || u.includes("DEC")) return "FLT";
  if (u.includes("TIME") || u.includes("DATE")) return "TS";
  if (u.includes("BOOL")) return "BOOL";
  return "STR";
}

export function ResultGridAndChart({
  result,
  theme,
  error,
  defaultView = "split",
}: ResultGridAndChartProps) {
  const [view, setView] = useState<"split" | "table" | "chart">(defaultView);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [chartKind, setChartKind] = useState<ChartKind>("bar");
  const [selectedX, setSelectedX] = useState<string>("");
  const [selectedY, setSelectedY] = useState<string>("");

  const { numericCols, dimCols, maxByCol } = useMemo(() => {
    if (!result || result.rows.length === 0) {
      return { numericCols: [] as string[], dimCols: [] as string[], maxByCol: {} as Record<string, number> };
    }
    const nums: string[] = [];
    const dims: string[] = [];
    const maxMap: Record<string, number> = {};
    for (const c of result.columns) {
      const sample = result.rows.find((r) => r[c.name] !== null && r[c.name] !== undefined)?.[c.name];
      if (isNumericValue(sample)) {
        nums.push(c.name);
        maxMap[c.name] = Math.max(
          ...result.rows.map((r) => (isNumericValue(r[c.name]) ? Math.abs(r[c.name] as number) : 0)),
          1
        );
      } else {
        dims.push(c.name);
      }
    }
    return { numericCols: nums, dimCols: dims, maxByCol: maxMap };
  }, [result]);

  const activeX = selectedX && result?.columns.some((c) => c.name === selectedX)
    ? selectedX
    : dimCols[0] ?? result?.columns[0]?.name ?? "";

  const activeY = selectedY && numericCols.includes(selectedY)
    ? selectedY
    : numericCols[0] ?? "";

  const sortedRows = useMemo(() => {
    if (!result) return [];
    const copy = [...result.rows];
    if (sortCol) {
      copy.sort((a, b) => {
        const av = a[sortCol];
        const bv = b[sortCol];
        if (isNumericValue(av) && isNumericValue(bv)) {
          return sortDir === "asc" ? (av as number) - (bv as number) : (bv as number) - (av as number);
        }
        return sortDir === "asc"
          ? String(av ?? "").localeCompare(String(bv ?? ""))
          : String(bv ?? "").localeCompare(String(av ?? ""));
      });
    }
    return copy;
  }, [result, sortCol, sortDir]);

  const palette = getChartPalette(theme);

  const chartOption = useMemo(() => {
    if (!result || !activeX || !activeY || result.rows.length === 0) return {};
    const slice = sortedRows.slice(0, 24);
    const xVals = slice.map((r) => formatCell(r[activeX]));
    const yVals = slice.map((r) => Number(r[activeY] ?? 0));

    if (chartKind === "scatter") {
      const y2 = numericCols[1] ?? activeY;
      return {
        backgroundColor: "transparent",
        tooltip: {
          trigger: "item",
          backgroundColor: palette.tooltipBg,
          borderColor: palette.tooltipBorder,
          textStyle: { color: "#f7f6f2", fontFamily: "JetBrains Mono", fontSize: 11 },
        },
        grid: { left: 52, right: 20, top: 28, bottom: 44 },
        xAxis: {
          name: activeY,
          nameLocation: "middle",
          nameGap: 26,
          type: "value",
          splitLine: { lineStyle: { color: palette.line } },
          axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
        },
        yAxis: {
          name: y2,
          type: "value",
          splitLine: { lineStyle: { color: palette.line } },
          axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
        },
        series: [
          {
            type: "scatter",
            symbolSize: 10,
            itemStyle: { color: palette.accent, opacity: 0.85 },
            data: slice.map((r) => [Number(r[activeY] ?? 0), Number(r[y2] ?? 0)]),
          },
        ],
      };
    }

    if (chartKind === "hbar") {
      return {
        backgroundColor: "transparent",
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          backgroundColor: palette.tooltipBg,
          borderColor: palette.tooltipBorder,
          textStyle: { color: "#f7f6f2", fontFamily: "JetBrains Mono", fontSize: 11 },
        },
        grid: { left: 108, right: 26, top: 16, bottom: 28 },
        xAxis: {
          type: "value",
          splitLine: { lineStyle: { color: palette.line } },
          axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
        },
        yAxis: {
          type: "category",
          inverse: true,
          data: xVals,
          axisLine: { lineStyle: { color: palette.line } },
          axisTick: { show: false },
          axisLabel: { color: palette.secondary, fontFamily: "JetBrains Mono", fontSize: 10.5 },
        },
        series: [
          {
            name: activeY,
            type: "bar",
            barMaxWidth: 18,
            data: yVals,
            itemStyle: { color: palette.accent },
          },
        ],
      };
    }

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        textStyle: { color: "#f7f6f2", fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      grid: { left: 48, right: 16, top: 20, bottom: 44 },
      xAxis: {
        type: "category",
        data: xVals,
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: {
          color: palette.secondary,
          fontFamily: "JetBrains Mono",
          fontSize: 10,
          interval: 0,
          rotate: xVals.length > 7 ? 24 : 0,
        },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      series: [
        {
          name: activeY,
          type: chartKind === "line" ? "line" : "bar",
          barMaxWidth: 28,
          smooth: 0.25,
          data: yVals,
          itemStyle: { color: chartKind === "line" ? palette.teal : palette.accent },
          lineStyle: { color: palette.teal, width: 2 },
          areaStyle: chartKind === "line" ? { color: palette.teal, opacity: 0.1 } : undefined,
        },
      ],
    };
  }, [result, activeX, activeY, sortedRows, chartKind, numericCols, palette]);

  function exportCsv() {
    if (!result) return;
    const header = result.columns.map((c) => c.name).join(",");
    const body = sortedRows
      .map((r) =>
        result.columns
          .map((c) => {
            const s = String(r[c.name] ?? "");
            return s.includes(",") || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(",")
      )
      .join("\n");
    const blob = new Blob([`${header}\n${body}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "localhouse-query.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportJson() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(sortedRows, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "localhouse-query.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (error) {
    return (
      <div className="p-5 font-mono-data text-[12px] leading-relaxed" style={{ color: "var(--crimson)", backgroundColor: "var(--crimson-soft)" }}>
        <div className="font-semibold mb-1">Query Execution Error</div>
        <pre className="whitespace-pre-wrap m-0">{error}</pre>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="flex h-64 items-center justify-center text-[13px] text-[var(--ink-muted)] font-mono-data">
        Run a query (⌘↵) to inspect rows and interactive charts.
      </div>
    );
  }

  const canChart = numericCols.length > 0 && result.rows.length > 0;

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b hairline bg-[var(--surface-alt)] px-3 py-1.5">
        <div className="flex items-center gap-1">
          {(
            [
              { id: "split", icon: Columns2, label: "Split" },
              { id: "table", icon: Table2, label: "Table" },
              { id: "chart", icon: BarChart3, label: "Chart" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setView(m.id)}
              className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                view === m.id
                  ? "bg-[var(--surface)] text-[var(--ink)] border hairline"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)] border border-transparent"
              }`}
            >
              <m.icon size={12} />
              <span>{m.label}</span>
            </button>
          ))}

          <span className="ml-2 font-mono-data text-[10.5px] text-[var(--ink-muted)]">
            {result.rowCount.toLocaleString()} rows · {result.elapsedMs.toFixed(1)} ms ·{" "}
            <span style={{ color: result.engine === "duckdb-wasm" ? "var(--teal)" : "var(--cobalt)" }}>
              {result.engine}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {view !== "table" && canChart && (
            <>
              <select
                value={chartKind}
                onChange={(e) => setChartKind(e.target.value as ChartKind)}
                className="border hairline bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-mono-data text-[var(--ink-secondary)]"
              >
                <option value="bar">Bar</option>
                <option value="hbar">H-Bar</option>
                <option value="line">Line</option>
                <option value="scatter">Scatter</option>
              </select>
              <select
                value={activeX}
                onChange={(e) => setSelectedX(e.target.value)}
                className="border hairline bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-mono-data text-[var(--ink-secondary)] max-w-[120px]"
              >
                {result.columns.map((c) => (
                  <option key={c.name} value={c.name}>
                    x: {c.name}
                  </option>
                ))}
              </select>
              <select
                value={activeY}
                onChange={(e) => setSelectedY(e.target.value)}
                className="border hairline bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-mono-data text-[var(--ink-secondary)] max-w-[120px]"
              >
                {numericCols.map((n) => (
                  <option key={n} value={n}>
                    y: {n}
                  </option>
                ))}
              </select>
            </>
          )}

          <button
            type="button"
            onClick={exportCsv}
            className="flex items-center gap-1 border hairline bg-[var(--surface)] px-2 py-0.5 text-[11px] font-mono-data text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
          >
            <Download size={11} />
            CSV
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="flex items-center gap-1 border hairline bg-[var(--surface)] px-2 py-0.5 text-[11px] font-mono-data text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
          >
            <Download size={11} />
            JSON
          </button>
        </div>
      </div>

      <div
        className={`grid flex-1 min-h-0 ${
          view === "split" && canChart ? "grid-cols-1 xl:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {(view === "table" || view === "split" || !canChart) && (
          <div className="overflow-auto max-h-[420px] border-r-0 xl:border-r hairline">
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-[var(--surface-alt)] border-b hairline">
                <tr>
                  {result.columns.map((c) => {
                    const isNum = numericCols.includes(c.name);
                    return (
                      <th
                        key={c.name}
                        onClick={() => {
                          if (sortCol === c.name) {
                            setSortDir((d) => (d === "asc" ? "desc" : "asc"));
                          } else {
                            setSortCol(c.name);
                            setSortDir(isNum ? "desc" : "asc");
                          }
                        }}
                        className={`cursor-pointer select-none whitespace-nowrap px-3 py-2 text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] ${
                          isNum ? "text-right" : "text-left"
                        }`}
                      >
                        <span className={`inline-flex items-center gap-1.5 ${isNum ? "flex-row-reverse" : ""}`}>
                          <span className="font-mono-data">{c.name}</span>
                          <span className="font-mono-data text-[9px] text-[var(--ink-muted)] font-normal">
                            {shortType(c.type)}
                          </span>
                          <ArrowUpDown size={10} className="opacity-40" />
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {sortedRows.slice(0, 120).map((row, idx) => (
                  <tr key={idx} className="data-row border-b hairline last:border-b-0">
                    {result.columns.map((c) => {
                      const val = row[c.name];
                      const isNum = numericCols.includes(c.name);
                      const pct = isNum && maxByCol[c.name]
                        ? Math.min(100, (Math.abs(Number(val ?? 0)) / maxByCol[c.name]) * 100)
                        : 0;
                      return (
                        <td
                          key={c.name}
                          className={`relative whitespace-nowrap px-3 py-1.5 font-mono-data text-[11.5px] ${
                            isNum
                              ? "text-right text-[var(--ink)]"
                              : "text-left text-[var(--ink-secondary)]"
                          }`}
                        >
                          {isNum && pct > 0 && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-y-0.5 right-1"
                              style={{
                                width: `${pct * 0.65}%`,
                                backgroundColor: "var(--accent-soft)",
                              }}
                            />
                          )}
                          <span className="relative">{formatCell(val)}</span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(view === "chart" || view === "split") && canChart && (
          <div className="bg-[var(--surface)] p-3 flex flex-col justify-center min-h-[260px]">
            <EChart option={chartOption} height={view === "chart" ? 360 : 280} />
          </div>
        )}
      </div>
    </div>
  );
}
