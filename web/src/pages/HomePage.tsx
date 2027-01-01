import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Database,
  Play,
  Terminal,
  GitBranch,
  Globe,
  Plus,
} from "lucide-react";
import { EChart } from "../components/EChart";
import { dataEngine, type QueryResult } from "../engine/duckdbEngine";
import { compilePipeSql } from "../engine/pipesqlWasm";
import { getChartPalette, type ThemeMode } from "../lib/theme";
import { SUITE_TOOLS, type AppRoute } from "../lib/routing";
import icegaugeR2 from "../data/icegauge-r2.json";
import icegaugeS3 from "../data/icegauge-s3.json";
import lakewatchPack from "../data/lakewatch-pack.json";
import lakewatchCoverage from "../data/lakewatch-coverage.json";
import {
  ZEROBUS_BENCHMARKS,
  ZEROBUS_CONFORMANCE,
  ZEROBUS_HARDWARE,
} from "../data/zerobus-benchmarks";

interface HomePageProps {
  theme: ThemeMode;
  onNavigate: (route: AppRoute) => void;
  pipesqlReady: boolean;
  duckReady: boolean;
}

const HERO_PIPE_QUERY = `FROM telemetry_events
|> WHERE verdict = 'PASS'
|> AGGREGATE count(*) AS events, round(avg(latency_ms), 1) AS avg_ms GROUP BY agent_id
|> ORDER BY events DESC`;

const INSTALL_MODES = [
  { id: "all", label: "All 5 Tools", cmd: "curl -fsSL https://get.localhouse.dev | sh" },
  { id: "single", label: "Single Binary", cmd: "curl -fsSL https://get.localhouse.dev/zerobusd | sh" },
  { id: "binstall", label: "cargo-binstall", cmd: "cargo binstall zerobusd pipesql-cli opensharing-cli icegauge-cli lw-cli" },
  { id: "ci", label: "GitHub Actions", cmd: "curl -fsSL https://get.localhouse.dev/pipesql | sh && pipesql check sql/*.sql" },
];

export function HomePage({ theme, onNavigate, pipesqlReady, duckReady }: HomePageProps) {
  const palette = getChartPalette(theme);
  const [installMode, setInstallMode] = useState("all");
  const [copied, setCopied] = useState(false);
  const [analyticsTab, setAnalyticsTab] = useState<"icegauge" | "lakewatch" | "zerobus">("icegauge");
  const [heroResult, setHeroResult] = useState<QueryResult | null>(null);
  const [heroCompileMs, setHeroCompileMs] = useState(0);
  const [stats, setStats] = useState(dataEngine.getTelemetryStats());
  const [ingesting, setIngesting] = useState(false);

  const activeInstall = INSTALL_MODES.find((m) => m.id === installMode) ?? INSTALL_MODES[0];

  async function refreshHeroQuery() {
    let sqlToRun = `SELECT agent_id, count(*) AS events, round(avg(latency_ms), 1) AS avg_ms FROM telemetry_events WHERE verdict = 'PASS' GROUP BY agent_id ORDER BY events DESC`;
    if (pipesqlReady) {
      const compiled = compilePipeSql(HERO_PIPE_QUERY, "databricks", "duckdb", false);
      setHeroCompileMs(compiled.elapsed_ms);
      if (compiled.ok && compiled.sql) sqlToRun = compiled.sql;
    }
    try {
      const res = await dataEngine.runSql(sqlToRun);
      setHeroResult(res);
    } catch {
      // ignore during early boot
    }
  }

  useEffect(() => {
    void refreshHeroQuery();
    const unsub = dataEngine.subscribe(() => {
      setStats(dataEngine.getTelemetryStats());
      void refreshHeroQuery();
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pipesqlReady, duckReady]);

  async function handleHeroIngest() {
    setIngesting(true);
    try {
      await dataEngine.ingestZerobusBatch(250, "JSON gRPC");
    } finally {
      setIngesting(false);
    }
  }

  function handleCopyInstall() {
    navigator.clipboard?.writeText(activeInstall.cmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  const heroChartOption = useMemo(() => {
    const rows = heroResult?.rows ?? [];
    const agents = rows.map((r) => String(r.agent_id));
    const events = rows.map((r) => Number(r.events ?? 0));
    const avgMs = rows.map((r) => Number(r.avg_ms ?? 0));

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
        left: 0,
        top: 0,
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 16,
        textStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10.5 },
      },
      grid: { left: 44, right: 46, top: 52, bottom: 32 },
      xAxis: {
        type: "category",
        data: agents,
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { color: palette.secondary, fontFamily: "JetBrains Mono", fontSize: 9.5, interval: 0 },
      },
      yAxis: [
        {
          type: "value",
          name: "events",
          nameTextStyle: { color: palette.muted, fontSize: 9.5, fontFamily: "JetBrains Mono" },
          splitLine: { lineStyle: { color: palette.line } },
          axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
        },
        {
          type: "value",
          name: "avg ms",
          nameTextStyle: { color: palette.muted, fontSize: 9.5, fontFamily: "JetBrains Mono" },
          splitLine: { show: false },
          axisLabel: { color: palette.teal, fontFamily: "JetBrains Mono", fontSize: 10 },
        },
      ],
      series: [
        {
          name: "PASS events",
          type: "bar",
          barMaxWidth: 26,
          data: events,
          itemStyle: { color: palette.accent },
        },
        {
          name: "avg latency (ms)",
          type: "line",
          yAxisIndex: 1,
          smooth: 0.25,
          symbol: "circle",
          symbolSize: 6,
          data: avgMs,
          itemStyle: { color: palette.teal },
          lineStyle: { color: palette.teal, width: 2 },
        },
      ],
    };
  }, [heroResult, palette]);

  // Real Icegauge R2 vs S3 analytics chart
  const icegaugeChartOption = useMemo(() => {
    const engines = icegaugeR2.engines.map((e) => e.engine);
    const r2Pass = icegaugeR2.engines.map((e) => e.pass);
    const s3Pass = icegaugeS3.engines.map((e) => e.pass);
    const r2Fail = icegaugeR2.engines.map((e) => e.fail);
    const s3Fail = icegaugeS3.engines.map((e) => e.fail);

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
        textStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      grid: { left: 42, right: 16, top: 38, bottom: 32 },
      xAxis: {
        type: "category",
        data: engines,
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { color: palette.secondary, fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        max: 17,
        name: "checks (of 17)",
        nameTextStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
        splitLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      series: [
        { name: "R2 Pass", type: "bar", stack: "r2", barMaxWidth: 24, data: r2Pass, itemStyle: { color: palette.teal } },
        { name: "R2 Fail", type: "bar", stack: "r2", barMaxWidth: 24, data: r2Fail, itemStyle: { color: palette.crimson } },
        { name: "S3 Pass", type: "bar", stack: "s3", barMaxWidth: 24, data: s3Pass, itemStyle: { color: palette.cobalt } },
        { name: "S3 Fail", type: "bar", stack: "s3", barMaxWidth: 24, data: s3Fail, itemStyle: { color: palette.accent } },
      ],
    };
  }, [palette]);

  const icegaugeLatencyOption = useMemo(() => {
    const engines = icegaugeR2.engines.map((e) => e.engine);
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
        textStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      grid: { left: 90, right: 24, top: 38, bottom: 28 },
      xAxis: {
        type: "value",
        name: "p50 (ms)",
        nameTextStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
        splitLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      yAxis: {
        type: "category",
        data: engines,
        inverse: true,
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { color: palette.secondary, fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      series: [
        {
          name: "R2 p50 (ms)",
          type: "bar",
          barMaxWidth: 14,
          data: icegaugeR2.engines.map((e) => e.p50_ms),
          itemStyle: { color: palette.teal },
        },
        {
          name: "S3 p50 (ms)",
          type: "bar",
          barMaxWidth: 14,
          data: icegaugeS3.engines.map((e) => e.p50_ms),
          itemStyle: { color: palette.cobalt },
        },
      ],
    };
  }, [palette]);

  // Real Lakewatch log-scale latency + MITRE tactic distribution
  const lakewatchLatencyOption = useMemo(() => {
    const b = lakewatchPack.benchmarks;
    const labels = [
      "Streaming SQL p50",
      "Scheduled Pipe p50",
      "Scheduled p99",
      "Streaming p99",
      "12-Rule Pack (rel)",
      "Parser 10k JSONL",
      "Cloud WH cold start",
    ];
    const values = [
      b.streaming_p50_ms,
      b.scheduled_p50_ms,
      b.scheduled_p99_ms,
      b.streaming_p99_ms,
      b.pack_test_release_ms,
      b.parser_ms,
      b.warehouse_cold_start_ms,
    ];
    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        textStyle: { color: "#f7f6f2", fontFamily: "JetBrains Mono", fontSize: 11 },
        formatter: (params: { name: string; value: number }[]) => {
          const p = params[0];
          return `${p.name}<br/><strong>${p.value.toLocaleString()} ms</strong>`;
        },
      },
      grid: { left: 138, right: 32, top: 20, bottom: 32 },
      xAxis: {
        type: "log",
        logBase: 10,
        name: "ms (log10)",
        nameTextStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
        splitLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      yAxis: {
        type: "category",
        data: labels,
        inverse: true,
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { color: palette.secondary, fontFamily: "JetBrains Mono", fontSize: 10.5 },
      },
      series: [
        {
          type: "bar",
          barMaxWidth: 18,
          data: values.map((v, i) => ({
            value: v,
            itemStyle: { color: i === values.length - 1 ? palette.crimson : palette.teal },
          })),
        },
      ],
    };
  }, [palette]);

  const lakewatchMitreOption = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of lakewatchCoverage.attack_coverage) {
      counts.set(item.tactic, (counts.get(item.tactic) ?? 0) + item.rules.length);
    }
    const entries = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        textStyle: { color: "#f7f6f2", fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      grid: { left: 138, right: 24, top: 20, bottom: 28 },
      xAxis: {
        type: "value",
        minInterval: 1,
        splitLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      yAxis: {
        type: "category",
        data: entries.map(([t]) => t),
        inverse: true,
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { color: palette.secondary, fontFamily: "JetBrains Mono", fontSize: 10.5 },
      },
      series: [
        {
          name: "Covered rules",
          type: "bar",
          barMaxWidth: 16,
          data: entries.map(([, n]) => n),
          itemStyle: { color: palette.accent },
        },
      ],
    };
  }, [palette]);

  // Real Zerobus Apple M3 Max benchmark chart
  const zerobusThroughputOption = useMemo(() => {
    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        textStyle: { color: "#f7f6f2", fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      grid: { left: 60, right: 24, top: 32, bottom: 32 },
      xAxis: {
        type: "category",
        data: ZEROBUS_BENCHMARKS.map((b) => b.shortLabel),
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { color: palette.secondary, fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        name: "rows / sec",
        nameTextStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
        splitLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      series: [
        {
          name: "Throughput (rows/s)",
          type: "bar",
          barMaxWidth: 44,
          data: ZEROBUS_BENCHMARKS.map((b, i) => ({
            value: b.rowsPerSec,
            itemStyle: {
              color: i === 0 ? palette.accent : i === 1 ? palette.teal : palette.cobalt,
            },
          })),
          label: {
            show: true,
            position: "top",
            fontFamily: "JetBrains Mono",
            fontSize: 11,
            color: palette.ink,
            formatter: "{c}/s",
          },
        },
      ],
    };
  }, [palette]);

  const zerobusLatencyOption = useMemo(() => {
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
        textStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      grid: { left: 52, right: 20, top: 36, bottom: 32 },
      xAxis: {
        type: "category",
        data: ZEROBUS_BENCHMARKS.map((b) => b.shortLabel),
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { color: palette.secondary, fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        name: "commit ms",
        nameTextStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
        splitLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      series: [
        {
          name: "p50 (ms)",
          type: "bar",
          barMaxWidth: 26,
          data: ZEROBUS_BENCHMARKS.map((b) => b.p50Ms),
          itemStyle: { color: palette.teal },
        },
        {
          name: "p99 (ms)",
          type: "bar",
          barMaxWidth: 26,
          data: ZEROBUS_BENCHMARKS.map((b) => b.p99Ms),
          itemStyle: { color: palette.amber },
        },
      ],
    };
  }, [palette]);

  return (
    <div>
      {/* BAND 1 — Asymmetric Editorial Hero + Live Working WASM Instrument */}
      <section className="drafting-bg border-b hairline">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 lg:grid-cols-12">
          {/* Left editorial column */}
          <div className="flex flex-col justify-between px-5 py-12 lg:col-span-5 lg:border-r lg:py-16 lg:px-10 hairline bg-[var(--bg)]/85">
            <div>
              <div className="font-mono-data text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)] flex items-center gap-2 mb-6">
                <span className="inline-block h-1.5 w-1.5" style={{ backgroundColor: "var(--accent)" }} />
                <span>Open-Source Rust Suite · v0.2–0.4</span>
              </div>

              <h1 className="font-serif-display text-[clamp(3rem,5.2vw,4.65rem)] leading-[0.98] text-[var(--ink)] mb-5">
                Local infrastructure for the{" "}
                <em className="italic" style={{ color: "var(--accent)" }}>
                  modern lakehouse.
                </em>
              </h1>

              <p className="text-[15.5px] leading-[1.62] text-[var(--ink-secondary)] max-w-[46ch] mb-8">
                Test Databricks Zerobus, Pipe Syntax (<code className="font-mono-data text-[13px] px-1 bg-[var(--surface-alt)]">|&gt;</code>),
                OpenSharing v2, Apache Iceberg REST, and Lakewatch detections{" "}
                <strong className="font-semibold text-[var(--ink)]">in your browser</strong>, on your laptop, or in
                zero-credential CI.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 mb-8">
                <button
                  type="button"
                  onClick={() => onNavigate({ page: "sandbox", tab: "pipesql" })}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                  style={{ backgroundColor: "var(--btn-ink-bg)", color: "var(--btn-ink-fg)" }}
                >
                  <Play size={13} fill="currentColor" />
                  <span>Open Web Sandbox</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: "sandbox", tab: "icegauge" })}
                  className="inline-flex items-center gap-2 border hairline-strong bg-[var(--surface)] px-4 py-2.5 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--surface-alt)] transition-colors cursor-pointer"
                >
                  <span>Explore Conformance Data</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>

            {/* Clean hairline install bar */}
            <div className="border hairline bg-[var(--surface)]">
              <div className="flex overflow-x-auto border-b hairline bg-[var(--surface-alt)]">
                {INSTALL_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setInstallMode(m.id)}
                    className={`shrink-0 px-3 py-2 text-[11px] font-mono-data cursor-pointer border-b-2 transition-colors ${
                      installMode === m.id
                        ? "bg-[var(--surface)] text-[var(--ink)] font-semibold"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink)] border-transparent"
                    }`}
                    style={{
                      borderBottomColor: installMode === m.id ? "var(--accent)" : "transparent",
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                <code className="font-mono-data text-[12px] text-[var(--ink)] overflow-x-auto whitespace-nowrap">
                  <span className="text-[var(--ink-muted)] select-none">$ </span>
                  {activeInstall.cmd}
                </code>
                <button
                  type="button"
                  onClick={handleCopyInstall}
                  aria-label="Copy install command"
                  className="shrink-0 flex items-center gap-1 border hairline bg-[var(--surface-alt)] px-2 py-1 font-mono-data text-[10.5px] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                >
                  {copied ? <Check size={11} style={{ color: "var(--teal)" }} /> : <Copy size={11} />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <div className="border-t hairline px-3 py-1.5 text-[10.5px] font-mono-data text-[var(--ink-muted)] flex justify-between gap-2">
                <span>MIT · SHA-256 verified binaries</span>
                <span>Not affiliated with Databricks</span>
              </div>
            </div>
          </div>

          {/* Right column: REAL live mini lakehouse running DuckDB-WASM + Rust pipesql-core */}
          <div className="flex flex-col lg:col-span-7 bg-[var(--surface)] border-t lg:border-t-0 hairline">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b hairline bg-[var(--surface-alt)] px-5 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <Database size={13} style={{ color: "var(--accent)" }} />
                <span className="font-mono-data text-[11px] font-semibold text-[var(--ink)]">
                  LIVE IN-BROWSER LAKEHOUSE
                </span>
                <span className="font-mono-data text-[10.5px] text-[var(--ink-muted)] hidden sm:inline">
                  Rust pipesql-core WASM + DuckDB-WASM
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono-data text-[11px] text-[var(--ink-secondary)] border hairline bg-[var(--surface)] px-2 py-0.5">
                  delta v{stats.deltaVersion} · {stats.totalRows.toLocaleString()} rows
                </span>
                <button
                  type="button"
                  disabled={ingesting}
                  onClick={() => void handleHeroIngest()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono-data font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  style={{ backgroundColor: "var(--accent)" }}
                >
                  <Plus size={12} />
                  <span>{ingesting ? "Committing…" : "Ingest 250 Events"}</span>
                </button>
              </div>
            </div>

            {/* Live Pipe SQL source strip */}
            <div className="border-b hairline bg-[var(--code-bg)] px-5 py-3 flex items-start justify-between gap-4">
              <pre className="font-mono-data text-[11.5px] leading-[1.55] text-[var(--code-ink)] m-0 overflow-x-auto">
                {HERO_PIPE_QUERY}
              </pre>
              <div className="hidden sm:flex flex-col items-end shrink-0 font-mono-data text-[10px] text-[var(--ink-muted)] gap-1">
                <span style={{ color: "var(--teal)" }}>
                  {pipesqlReady ? `compile ${heroCompileMs.toFixed(2)} ms` : "loading wasm…"}
                </span>
                <span>
                  {heroResult ? `query ${heroResult.elapsedMs.toFixed(1)} ms` : "booting duckdb…"}
                </span>
              </div>
            </div>

            {/* Live Apache ECharts visualization backed by real DuckDB-WASM query */}
            <div className="px-5 pt-4 pb-3 flex-1 flex flex-col justify-center gap-2">
              <div className="flex items-center justify-between">
                <span className="font-mono-data text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                  main.telemetry.events — volume &amp; mean latency by agent_id
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: "sandbox", tab: "pipesql" })}
                  className="font-mono-data text-[10.5px] text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Edit in Sandbox</span>
                  <ArrowUpRight size={11} />
                </button>
              </div>
              <EChart option={heroChartOption} height={310} />
            </div>

            {/* Measured telemetry footer strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 border-t hairline bg-[var(--surface-alt)] divide-x divide-y sm:divide-y-0 hairline">
              <div className="px-4 py-3">
                <div className="font-mono-data text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                  Pipe SQL Parity
                </div>
                <div className="font-mono-data text-[17px] font-semibold text-[var(--ink)] mt-0.5">
                  122 / 122
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="font-mono-data text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                  Zerobus VCR Diff
                </div>
                <div className="font-mono-data text-[17px] font-semibold mt-0.5" style={{ color: "var(--teal)" }}>
                  0 diffs
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="font-mono-data text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                  Iceberg Cassettes
                </div>
                <div className="font-mono-data text-[17px] font-semibold text-[var(--ink)] mt-0.5">
                  86 scrubbed
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="font-mono-data text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                  Lakewatch p50
                </div>
                <div className="font-mono-data text-[17px] font-semibold text-[var(--ink)] mt-0.5">
                  1.05 ms
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 2 — Three Ways to Run: Web-Based Offering vs Local CLI vs CI */}
      <section className="border-b hairline bg-[var(--bg)]">
        <div className="mx-auto max-w-[1440px] px-5 lg:px-10 py-14">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <div className="font-mono-data text-[10.5px] uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-2">
                01 · Deployment Surface
              </div>
              <h2 className="font-serif-display text-[clamp(2rem,3.4vw,2.75rem)] leading-[1.06] text-[var(--ink)]">
                Browser sandbox, single binary, or PR gate.
              </h2>
            </div>
            <p className="text-[13.5px] text-[var(--ink-secondary)] max-w-[44ch]">
              Zero Docker stacks, zero JVM cold starts, zero cloud credentials. Run the exact same Rust logic in WebAssembly or natively in CI.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 border hairline divide-y md:divide-y-0 md:divide-x hairline bg-[var(--surface)]">
            <div className="p-6 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center gap-2 text-[var(--accent)] mb-3">
                  <Globe size={16} />
                  <span className="font-mono-data text-[11px] font-semibold uppercase tracking-[0.1em]">
                    Web Sandbox · Instant
                  </span>
                </div>
                <h3 className="text-[16px] font-semibold text-[var(--ink)] mb-2">
                  Full-stack lakehouse in the browser
                </h3>
                <p className="text-[13.5px] leading-[1.6] text-[var(--ink-secondary)]">
                  Execute Databricks <code className="font-mono-data text-[12px]">|&gt;</code> Pipe SQL compiled by real Rust WASM against DuckDB-WASM tables, simulate Zerobus Delta commits, inspect 136 live Iceberg outcomes, and run Lakewatch detections outputting SARIF 2.1.0.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: "sandbox", tab: "pipesql" })}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-mono-data font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                <span>Launch localhouse.dev/sandbox</span>
                <ArrowRight size={13} />
              </button>
            </div>

            <div className="p-6 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center gap-2 text-[var(--teal)] mb-3">
                  <Terminal size={16} />
                  <span className="font-mono-data text-[11px] font-semibold uppercase tracking-[0.1em]">
                    Local Binaries · Native Rust
                  </span>
                </div>
                <h3 className="text-[16px] font-semibold text-[var(--ink)] mb-2">
                  Edge-served SHA-256 installer
                </h3>
                <p className="text-[13.5px] leading-[1.6] text-[var(--ink-secondary)]">
                  One POSIX shell command installs prebuilt macOS &amp; Linux binaries directly from GitHub Releases with SHA-256 verification. Or pull via <code className="font-mono-data text-[12px]">cargo binstall</code>.
                </p>
              </div>
              <a
                href="https://get.localhouse.dev"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[12.5px] font-mono-data font-semibold text-[var(--teal)] hover:underline"
              >
                <span>Inspect get.localhouse.dev script</span>
                <ArrowUpRight size={13} />
              </a>
            </div>

            <div className="p-6 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center gap-2 text-[var(--cobalt)] mb-3">
                  <GitBranch size={16} />
                  <span className="font-mono-data text-[11px] font-semibold uppercase tracking-[0.1em]">
                    Offline CI · Zero Spend
                  </span>
                </div>
                <h3 className="text-[16px] font-semibold text-[var(--ink)] mb-2">
                  Deterministic pull-request gating
                </h3>
                <p className="text-[13.5px] leading-[1.6] text-[var(--ink-secondary)]">
                  Catch dialect regressions, Iceberg REST catalog breaks, schema rejections (<code className="font-mono-data text-[12px]">4044</code>), and MITRE detection gaps in seconds — backed by scrubbed live Databricks VCR fixtures.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: "sandbox", tab: "icegauge" })}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-mono-data font-semibold text-[var(--cobalt)] hover:underline cursor-pointer"
              >
                <span>Inspect real R2 vs S3 diff</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 3 — Measured Data & Conformance Analytics Studio */}
      <section className="border-b hairline bg-[var(--surface)]">
        <div className="mx-auto max-w-[1440px] px-5 lg:px-10 py-14">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <div className="font-mono-data text-[10.5px] uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-2">
                02 · Measured Telemetry &amp; Conformance
              </div>
              <h2 className="font-serif-display text-[clamp(2rem,3.4vw,2.75rem)] leading-[1.06] text-[var(--ink)]">
                Zero fabricated numbers. Every chart is real repo data.
              </h2>
            </div>

            <div className="flex border hairline bg-[var(--surface-alt)]">
              {(
                [
                  { id: "icegauge", label: "Iceberg R2 vs S3" },
                  { id: "lakewatch", label: "Lakewatch Latency & MITRE" },
                  { id: "zerobus", label: "Zerobus M3 Max Bench" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAnalyticsTab(t.id)}
                  className={`px-3.5 py-2 font-mono-data text-[11.5px] cursor-pointer transition-colors ${
                    analyticsTab === t.id
                      ? "bg-[var(--surface)] text-[var(--ink)] font-semibold border-b-2"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)] border-b-2 border-transparent"
                  }`}
                  style={{
                    borderBottomColor: analyticsTab === t.id ? "var(--accent)" : "transparent",
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {analyticsTab === "icegauge" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 border hairline divide-y lg:divide-y-0 lg:divide-x hairline">
              <div className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[var(--ink)]">
                      Engine Pass / Fail Breakdown (17 Checks · Unity Catalog)
                    </h3>
                    <p className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                      Captured 2026-12-13 · Cloudflare R2 (icegauge_r2) vs Workspace S3 (icegauge_s3)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: "sandbox", tab: "icegauge" })}
                    className="font-mono-data text-[11px] text-[var(--accent)] hover:underline cursor-pointer shrink-0"
                  >
                    Full 17×4 Matrix →
                  </button>
                </div>
                <EChart option={icegaugeChartOption} height={290} />
              </div>
              <div className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[var(--ink)]">
                      Median Request Latency by Engine (p50 ms)
                    </h3>
                    <p className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                      6 ACL-driven PASS → FAIL regressions detected between R2 and S3
                    </p>
                  </div>
                  <a
                    href="https://icegauge.localhouse.dev/reports/databricks-r2-vs-s3-diff.html"
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono-data text-[11px] text-[var(--cobalt)] hover:underline shrink-0"
                  >
                    Raw Diff ↗
                  </a>
                </div>
                <EChart option={icegaugeLatencyOption} height={290} />
              </div>
            </div>
          )}

          {analyticsTab === "lakewatch" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 border hairline divide-y lg:divide-y-0 lg:divide-x hairline">
              <div className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[var(--ink)]">
                      Offline Rule Loop vs Cloud Cold Start (log10 ms)
                    </h3>
                    <p className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                      {lakewatchPack.benchmarks.events.toLocaleString()} JSONL → Parquet in {lakewatchPack.benchmarks.parser_ms} ms ({lakewatchPack.benchmarks.parser_eps.toLocaleString()} ev/s)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: "sandbox", tab: "lakewatch" })}
                    className="font-mono-data text-[11px] text-[var(--accent)] hover:underline cursor-pointer shrink-0"
                  >
                    Run Rules →
                  </button>
                </div>
                <EChart option={lakewatchLatencyOption} height={290} />
              </div>
              <div className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[var(--ink)]">
                      MITRE ATT&amp;CK v{lakewatchCoverage.summary.attack_version} Rule Coverage by Tactic
                    </h3>
                    <p className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                      {lakewatchCoverage.summary.total_rules} shipped rules · {lakewatchCoverage.summary.attack_techniques.length} ATT&amp;CK · {lakewatchCoverage.summary.atlas_techniques.length} ATLAS v{lakewatchCoverage.summary.atlas_version}
                    </p>
                  </div>
                </div>
                <EChart option={lakewatchMitreOption} height={290} />
              </div>
            </div>
          )}

          {analyticsTab === "zerobus" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 border hairline divide-y lg:divide-y-0 lg:divide-x hairline">
              <div className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[var(--ink)]">
                      End-to-End ACID Delta Commit Throughput (120,000 rows)
                    </h3>
                    <p className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                      {ZEROBUS_HARDWARE}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: "sandbox", tab: "zerobus" })}
                    className="font-mono-data text-[11px] text-[var(--accent)] hover:underline cursor-pointer shrink-0"
                  >
                    Open Console →
                  </button>
                </div>
                <EChart option={zerobusThroughputOption} height={290} />
              </div>
              <div className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[var(--ink)]">
                      Commit Latency Distribution (p50 vs p99 ms)
                    </h3>
                    <p className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                      {ZEROBUS_CONFORMANCE.protoVersion} · {ZEROBUS_CONFORMANCE.cassettes} live cassettes · {ZEROBUS_CONFORMANCE.strictDiffs} strict diffs
                    </p>
                  </div>
                </div>
                <EChart option={zerobusLatencyOption} height={290} />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* BAND 4 — Architectural Suite Directory Table */}
      <section className="border-b hairline bg-[var(--bg)]">
        <div className="mx-auto max-w-[1440px] px-5 lg:px-10 py-14">
          <div className="mb-8">
            <div className="font-mono-data text-[10.5px] uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-2">
              03 · Five-Stage Suite
            </div>
            <h2 className="font-serif-display text-[clamp(2rem,3.4vw,2.75rem)] leading-[1.06] text-[var(--ink)]">
              Ingest, query, share, verify, secure.
            </h2>
          </div>

          <div className="border hairline bg-[var(--surface)] overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="bg-[var(--surface-alt)] border-b hairline">
                <tr className="font-mono-data text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                  <th className="px-4 py-3 font-medium">Stage</th>
                  <th className="px-4 py-3 font-medium">Component</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Measured Proof</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {SUITE_TOOLS.map((t) => (
                  <tr key={t.id} className="data-row border-b hairline last:border-b-0 align-top">
                    <td className="px-4 py-4 font-mono-data text-[11.5px] whitespace-nowrap">
                      <span className="text-[var(--accent)] font-semibold">{t.stage}</span>
                      <span className="text-[var(--ink-muted)]"> · {t.category}</span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="font-semibold text-[14px] text-[var(--ink)]">{t.name}</div>
                      <div className="font-mono-data text-[11px] text-[var(--ink-muted)]">
                        {t.crate} {t.version}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-[13px] text-[var(--ink-secondary)] max-w-[46ch] leading-[1.55]">
                      {t.summary}
                    </td>
                    <td className="px-4 py-4 font-mono-data text-[11.5px] text-[var(--teal)] whitespace-nowrap">
                      {t.proof}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate(
                              t.id === "zerobus"
                                ? { page: "sandbox", tab: "zerobus" }
                                : { page: "sandbox", tab: t.id }
                            )
                          }
                          className="border hairline-strong bg-[var(--surface-alt)] px-2.5 py-1 font-mono-data text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                        >
                          Open Studio
                        </button>
                        <a
                          href={`https://crates.io/crates/${t.crate}`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono-data text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                        >
                          crates.io
                        </a>
                        <a
                          href={t.repo}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono-data text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                        >
                          GitHub ↗
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Compact Next Lanes row — now shipped on GitHub */}
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border hairline divide-y sm:divide-y-0 sm:divide-x hairline bg-[var(--surface)]">
            {[
              { tag: "New · v0.1.0", name: "localhouse-cli", href: "https://github.com/david-engelmann/localhouse-cli", desc: "Single `localhouse up` orchestrator unifying storage, OAuth/UC identity, and local console." },
              { tag: "New · v0.1.0", name: "vectorhouse-local", href: "https://github.com/david-engelmann/vectorhouse-local", desc: "Local Vector Search (Delta-Sync + ANN) and Mosaic AI Gateway routes offline." },
              { tag: "New · v0.1.0", name: "sqlhouse-local", href: "https://github.com/david-engelmann/sqlhouse-local", desc: "Wire-compatible `/api/2.0/sql/statements` + UC Volumes powered by DataFusion & pipesql." },
              { tag: "New · v0.1.0", name: "lakeflow-local", href: "https://github.com/david-engelmann/lakeflow-local", desc: "Offline Asset Bundles & DLT DAG/expectation validator emitting SARIF in 200 ms." },
            ].map((lane) => (
              <a
                key={lane.name}
                href={lane.href}
                target="_blank"
                rel="noreferrer"
                className="group p-5 block hover:bg-[var(--surface-alt)] transition-colors"
              >
                <div className="flex items-center justify-between font-mono-data text-[10px] uppercase tracking-[0.12em] mb-1.5">
                  <span style={{ color: "var(--teal)" }}>{lane.tag}</span>
                  <ArrowUpRight size={12} className="text-[var(--ink-muted)] group-hover:text-[var(--accent)]" />
                </div>
                <div className="text-[14px] font-semibold text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors mb-1">{lane.name}</div>
                <p className="text-[12.5px] leading-[1.55] text-[var(--ink-secondary)]">{lane.desc}</p>
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
