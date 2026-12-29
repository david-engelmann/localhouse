import { useMemo, useState } from "react";
import { ArrowRight, Play, Plus, ShieldCheck } from "lucide-react";
import { EChart } from "../components/EChart";
import { dataEngine } from "../engine/duckdbEngine";
import {
  ZEROBUS_BENCHMARKS,
  ZEROBUS_CONFORMANCE,
  ZEROBUS_HARDWARE,
} from "../data/zerobus-benchmarks";
import { getChartPalette, type ThemeMode } from "../lib/theme";
import type { AppRoute } from "../lib/routing";

interface ZerobusPageProps {
  theme: ThemeMode;
  onNavigate: (route: AppRoute) => void;
}

export function ZerobusPage({ theme, onNavigate }: ZerobusPageProps) {
  const palette = getChartPalette(theme);
  const [stats, setStats] = useState(dataEngine.getTelemetryStats());
  const [busy, setBusy] = useState(false);

  async function ingest(format: "JSON gRPC" | "Avro PersistentStream" | "Arrow Flight", count: number) {
    setBusy(true);
    try {
      await dataEngine.ingestZerobusBatch(count, format);
      setStats(dataEngine.getTelemetryStats());
    } finally {
      setBusy(false);
    }
  }

  const benchOption = useMemo(() => {
    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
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
      grid: { left: 56, right: 54, top: 54, bottom: 32 },
      xAxis: {
        type: "category",
        data: ZEROBUS_BENCHMARKS.map((b) => b.shortLabel),
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { color: palette.secondary, fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      yAxis: [
        {
          type: "value",
          name: "rows/s",
          nameTextStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
          splitLine: { lineStyle: { color: palette.line } },
          axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
        },
        {
          type: "value",
          name: "p99 ms",
          nameTextStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
          splitLine: { show: false },
          axisLabel: { color: palette.teal, fontFamily: "JetBrains Mono", fontSize: 10 },
        },
      ],
      series: [
        {
          name: "Throughput (rows/s)",
          type: "bar",
          barMaxWidth: 36,
          data: ZEROBUS_BENCHMARKS.map((b) => b.rowsPerSec),
          itemStyle: { color: palette.accent },
        },
        {
          name: "p99 Commit (ms)",
          type: "line",
          yAxisIndex: 1,
          symbolSize: 8,
          data: ZEROBUS_BENCHMARKS.map((b) => b.p99Ms),
          itemStyle: { color: palette.teal },
          lineStyle: { color: palette.teal, width: 2 },
        },
      ],
    };
  }, [palette]);

  return (
    <div className="mx-auto max-w-[1440px] px-5 lg:px-10 py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 border hairline bg-[var(--surface)]">
        <div className="p-8 lg:col-span-6 lg:border-r hairline flex flex-col justify-between">
          <div>
            <div className="font-mono-data text-[10.5px] uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-4">
              01 · zerobus-local (zerobusd) · v0.2.1
            </div>
            <h1 className="font-serif-display text-[clamp(2.5rem,4.5vw,3.9rem)] leading-[1.02] text-[var(--ink)] mb-4">
              MinIO for Databricks{" "}
              <em className="italic" style={{ color: "var(--accent)" }}>
                Zerobus Ingest.
              </em>
            </h1>
            <p className="text-[15px] leading-[1.6] text-[var(--ink-secondary)] max-w-[50ch] mb-6">
              Point the official Rust (<code className="font-mono-data text-[13px]">v3.3.0</code>) or Python Zerobus SDK at{" "}
              <code className="font-mono-data text-[13px]">127.0.0.1</code> — changing only endpoint &amp; credentials — and land real ACID Delta Lake tables with zero cloud spend.
            </p>

            <div className="flex flex-wrap gap-2.5 mb-8">
              <button
                type="button"
                onClick={() => onNavigate({ page: "sandbox", tab: "zerobus" })}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer"
                style={{ backgroundColor: "var(--btn-ink-bg)", color: "var(--btn-ink-fg)" }}
              >
                <Play size={13} fill="currentColor" />
                <span>Open Interactive Console Sandbox</span>
              </button>
              <a
                href="https://github.com/david-engelmann/zerobus-local"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 border hairline-strong px-4 py-2.5 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--surface-alt)]"
              >
                <span>GitHub</span>
                <ArrowRight size={13} />
              </a>
            </div>
          </div>

          <div className="border hairline bg-[var(--code-bg)] p-4 font-mono-data text-[12px] leading-[1.6] overflow-x-auto">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)] mb-2">
              Drop-in SDK diff
            </div>
            <div>let sdk = ZerobusSdk::builder()</div>
            <div style={{ color: "var(--crimson)" }}>-   .endpoint("https://&lt;ws&gt;.zerobus.us-west-2.cloud.databricks.com")</div>
            <div style={{ color: "var(--teal)" }}>+   .endpoint("http://127.0.0.1:50051")</div>
            <div style={{ color: "var(--crimson)" }}>-   .unity_catalog_url("https://&lt;ws&gt;.cloud.databricks.com")</div>
            <div style={{ color: "var(--teal)" }}>+   .unity_catalog_url("http://127.0.0.1:8080")</div>
            <div>    .no_tls().build()?;</div>
          </div>
        </div>

        <div className="p-8 lg:col-span-6 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="font-mono-data text-[11px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                Live Delta Commit Bench · {ZEROBUS_HARDWARE.split(" · ")[0]}
              </span>
              <span className="inline-flex items-center gap-1 font-mono-data text-[11px]" style={{ color: "var(--teal)" }}>
                <ShieldCheck size={13} />
                {ZEROBUS_CONFORMANCE.cassettes} cassettes / {ZEROBUS_CONFORMANCE.strictDiffs} diffs
              </span>
            </div>
            <EChart option={benchOption} height={260} />
          </div>

          <div className="border hairline bg-[var(--surface-alt)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <div className="font-mono-data text-[11px] font-semibold text-[var(--ink)]">
                  SHARED SANDBOX STREAM · main.telemetry.events
                </div>
                <div className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                  delta v{stats.deltaVersion} · {stats.totalRows.toLocaleString()} committed rows · {stats.fileCount} Parquet file(s)
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: "sandbox", tab: "pipesql" })}
                className="font-mono-data text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                Query in Pipe SQL →
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void ingest("JSON gRPC", 250)}
                className="inline-flex items-center gap-1 px-3 py-1.5 font-mono-data text-[11px] font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--accent)" }}
              >
                <Plus size={12} /> Stream 250 JSON (gRPC)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void ingest("Avro PersistentStream", 100)}
                className="inline-flex items-center gap-1 border hairline-strong bg-[var(--surface)] px-3 py-1.5 font-mono-data text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--teal)] cursor-pointer"
              >
                <Plus size={12} /> Stream 100 Avro
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Measured Table */}
      <div className="mt-8 border hairline bg-[var(--surface)] overflow-x-auto">
        <table className="w-full border-collapse text-left font-mono-data text-[12px]">
          <thead className="bg-[var(--surface-alt)] border-b hairline text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
            <tr>
              <th className="px-4 py-3">Frontend</th>
              <th className="px-4 py-3 text-right">Rows</th>
              <th className="px-4 py-3 text-right">Elapsed</th>
              <th className="px-4 py-3 text-right">Throughput</th>
              <th className="px-4 py-3 text-right">p50</th>
              <th className="px-4 py-3 text-right">p99</th>
            </tr>
          </thead>
          <tbody>
            {ZEROBUS_BENCHMARKS.map((b) => (
              <tr key={b.frontend} className="data-row border-b hairline last:border-b-0">
                <td className="px-4 py-3 font-semibold text-[var(--ink)]">{b.frontend}</td>
                <td className="px-4 py-3 text-right text-[var(--ink-secondary)]">{b.rows.toLocaleString()}</td>
                <td className="px-4 py-3 text-right text-[var(--ink-secondary)]">{b.elapsedSec.toFixed(2)} s</td>
                <td className="px-4 py-3 text-right font-semibold" style={{ color: "var(--accent)" }}>
                  {b.rowsPerSec.toLocaleString()} rows/s
                </td>
                <td className="px-4 py-3 text-right" style={{ color: "var(--teal)" }}>{b.p50Ms.toFixed(2)} ms</td>
                <td className="px-4 py-3 text-right text-[var(--ink-secondary)]">{b.p99Ms.toFixed(2)} ms</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
