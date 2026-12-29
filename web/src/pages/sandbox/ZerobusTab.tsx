import { useEffect, useMemo, useState } from "react";
import { Plus, ShieldAlert, Layers, ArrowRight, AlertTriangle } from "lucide-react";
import { EChart } from "../../components/EChart";
import { dataEngine } from "../../engine/duckdbEngine";
import { getChartPalette, type ThemeMode } from "../../lib/theme";

interface ZerobusTabProps {
  theme: ThemeMode;
  onQueryTable: (sql: string) => void;
}

export function ZerobusTab({ theme, onQueryTable }: ZerobusTabProps) {
  const palette = getChartPalette(theme);
  const [stats, setStats] = useState(dataEngine.getTelemetryStats());
  const [lastEvent, setLastEvent] = useState<string>("Ready — connected to live DuckDB-WASM table main.telemetry.events.");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return dataEngine.subscribe(() => {
      setStats(dataEngine.getTelemetryStats());
    });
  }, []);

  async function stream(format: "JSON gRPC" | "Avro PersistentStream" | "Arrow Flight", count: number) {
    setBusy(true);
    try {
      const entry = await dataEngine.ingestZerobusBatch(count, format);
      setLastEvent(
        `COMMIT OK · delta v${entry.version} · +${count} rows via ${format} · ${entry.fileName} (${entry.p50Ms} ms)`
      );
    } finally {
      setBusy(false);
    }
  }

  function injectSchemaError() {
    dataEngine.recordFault("schema");
    setLastEvent(
      `HTTP 400 / Error 4044 · SchemaValidationCause::MISSING_REQUIRED_FIELD ("event_id" is NOT NULL) — rejected before Delta commit.`
    );
  }

  function injectRbacError() {
    dataEngine.recordFault("rbac");
    setLastEvent(
      `gRPC PERMISSION_DENIED (403) · principal "sp-readonly" lacks MODIFY on main.telemetry.events (request_id=req_01j9f82a).`
    );
  }

  function handleCompact() {
    dataEngine.compactDelta();
    setLastEvent("OPTIMIZE COMPLETE · coalesced active Parquet files into 1 ZSTD file.");
  }

  const commitChartOption = useMemo(() => {
    const ordered = [...stats.commits].reverse();
    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        textStyle: { color: "#f7f6f2", fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      legend: {
        top: 0,
        left: 0,
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 16,
        textStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10.5 },
      },
      grid: { left: 48, right: 44, top: 50, bottom: 28 },
      xAxis: {
        type: "category",
        data: ordered.map((c) => `v${c.version}`),
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { color: palette.secondary, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      yAxis: [
        {
          type: "value",
          name: "rows",
          nameTextStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 9.5 },
          splitLine: { lineStyle: { color: palette.line } },
          axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
        },
        {
          type: "value",
          name: "ms",
          nameTextStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 9.5 },
          splitLine: { show: false },
          axisLabel: { color: palette.teal, fontFamily: "JetBrains Mono", fontSize: 10 },
        },
      ],
      series: [
        {
          name: "Rows Added",
          type: "bar",
          barMaxWidth: 26,
          data: ordered.map((c) => c.rowsAdded),
          itemStyle: { color: palette.accent },
        },
        {
          name: "Commit ms",
          type: "line",
          yAxisIndex: 1,
          symbolSize: 6,
          data: ordered.map((c) => c.p50Ms),
          itemStyle: { color: palette.teal },
          lineStyle: { color: palette.teal, width: 2 },
        },
      ],
    };
  }, [stats.commits, palette]);

  return (
    <div className="flex flex-col flex-1 overflow-auto bg-[var(--bg)]">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 border-b hairline bg-[var(--surface)] divide-x divide-y lg:divide-y-0 hairline">
        <div className="px-5 py-3.5">
          <div className="font-mono-data text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">Committed Rows</div>
          <div className="font-mono-data text-[22px] font-semibold text-[var(--ink)] mt-0.5">{stats.totalRows.toLocaleString()}</div>
        </div>
        <div className="px-5 py-3.5">
          <div className="font-mono-data text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">Delta Version</div>
          <div className="font-mono-data text-[22px] font-semibold mt-0.5" style={{ color: "var(--teal)" }}>v{stats.deltaVersion}</div>
        </div>
        <div className="px-5 py-3.5">
          <div className="font-mono-data text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">Active Parquet Files</div>
          <div className="font-mono-data text-[22px] font-semibold text-[var(--ink)] mt-0.5">{stats.fileCount}</div>
        </div>
        <div className="px-5 py-3.5">
          <div className="font-mono-data text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">Schema Rejects (4044)</div>
          <div className="font-mono-data text-[22px] font-semibold mt-0.5" style={{ color: stats.schemaRejections > 0 ? "var(--amber)" : "var(--ink)" }}>{stats.schemaRejections}</div>
        </div>
        <div className="px-5 py-3.5">
          <div className="font-mono-data text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">RBAC Denials (403)</div>
          <div className="font-mono-data text-[22px] font-semibold mt-0.5" style={{ color: stats.rbacDenials > 0 ? "var(--crimson)" : "var(--ink)" }}>{stats.rbacDenials}</div>
        </div>
      </div>

      {/* Producer controls */}
      <div className="flex flex-wrap items-center gap-2 border-b hairline bg-[var(--surface-alt)] px-5 py-3">
        <span className="font-mono-data text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)] mr-1">
          Produce:
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => void stream("JSON gRPC", 250)}
          className="inline-flex items-center gap-1 px-3 py-1.5 font-mono-data text-[11px] font-semibold text-white cursor-pointer"
          style={{ backgroundColor: "var(--accent)" }}
        >
          <Plus size={12} /> 250 JSON (gRPC)
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void stream("Avro PersistentStream", 100)}
          className="inline-flex items-center gap-1 border hairline-strong bg-[var(--surface)] px-3 py-1.5 font-mono-data text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--teal)] cursor-pointer"
        >
          <Plus size={12} /> 100 Avro (PersistentStream)
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void stream("Arrow Flight", 150)}
          className="inline-flex items-center gap-1 border hairline-strong bg-[var(--surface)] px-3 py-1.5 font-mono-data text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--cobalt)] cursor-pointer"
        >
          <Plus size={12} /> 150 Arrow Flight
        </button>
        <button
          type="button"
          onClick={injectSchemaError}
          className="inline-flex items-center gap-1 border px-3 py-1.5 font-mono-data text-[11px] font-medium cursor-pointer"
          style={{ borderColor: "var(--amber)", color: "var(--amber)", backgroundColor: "var(--amber-soft)" }}
        >
          <AlertTriangle size={12} /> Schema Mismatch (4044)
        </button>
        <button
          type="button"
          onClick={injectRbacError}
          className="inline-flex items-center gap-1 border px-3 py-1.5 font-mono-data text-[11px] font-medium cursor-pointer"
          style={{ borderColor: "var(--crimson)", color: "var(--crimson)", backgroundColor: "var(--crimson-soft)" }}
        >
          <ShieldAlert size={12} /> RBAC Denial (403)
        </button>
        <button
          type="button"
          onClick={handleCompact}
          className="inline-flex items-center gap-1 border hairline-strong bg-[var(--surface)] px-3 py-1.5 font-mono-data text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
        >
          <Layers size={12} /> Compact Delta
        </button>
        <button
          type="button"
          onClick={() =>
            onQueryTable(`FROM telemetry_events\n|> AGGREGATE count(*) AS rows, round(avg(latency_ms), 1) AS avg_ms GROUP BY verdict, agent_id\n|> ORDER BY rows DESC`)
          }
          className="ml-auto inline-flex items-center gap-1 font-mono-data text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
        >
          <span>Query in Pipe SQL</span>
          <ArrowRight size={12} />
        </button>
      </div>

      {/* Live status log */}
      <div className="border-b hairline bg-[var(--code-bg)] px-5 py-2 font-mono-data text-[11.5px] text-[var(--code-ink)]">
        <span className="text-[var(--ink-muted)] mr-2">EVENT</span>
        {lastEvent}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0">
        {/* Commit timeline EChart */}
        <div className="lg:col-span-6 p-5 border-b lg:border-b-0 lg:border-r hairline bg-[var(--surface)]">
          <div className="font-mono-data text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-muted)] mb-2">
            _delta_log Commit Volume &amp; Latency History
          </div>
          <EChart option={commitChartOption} height={300} />
        </div>

        {/* Real _delta_log JSON commit table */}
        <div className="lg:col-span-6 bg-[var(--surface)] overflow-auto">
          <div className="border-b hairline bg-[var(--surface-alt)] px-4 py-2 font-mono-data text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Transaction Log (_delta_log/*.json)
          </div>
          <table className="w-full border-collapse text-left font-mono-data text-[11.5px]">
            <thead className="border-b hairline text-[10px] uppercase text-[var(--ink-muted)]">
              <tr>
                <th className="px-4 py-2">Ver</th>
                <th className="px-4 py-2">Op / Format</th>
                <th className="px-4 py-2 text-right">Rows</th>
                <th className="px-4 py-2 text-right">Bytes</th>
                <th className="px-4 py-2 text-right">ms</th>
              </tr>
            </thead>
            <tbody>
              {stats.commits.map((c) => (
                <tr key={c.version} className="data-row border-b hairline last:border-b-0">
                  <td className="px-4 py-2 font-semibold" style={{ color: "var(--teal)" }}>v{c.version}</td>
                  <td className="px-4 py-2">
                    <div className="text-[var(--ink)]">{c.operation} · {c.format}</div>
                    <div className="text-[10px] text-[var(--ink-muted)]">{c.fileName}</div>
                  </td>
                  <td className="px-4 py-2 text-right text-[var(--ink)]">+{c.rowsAdded}</td>
                  <td className="px-4 py-2 text-right text-[var(--ink-secondary)]">{c.bytes.toLocaleString()}</td>
                  <td className="px-4 py-2 text-right text-[var(--ink-secondary)]">{c.p50Ms.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
