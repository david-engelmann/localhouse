import { useEffect, useState } from "react";
import { Play, Sparkles, Wand2, Copy, Check, Code2, FileJson, AlignLeft } from "lucide-react";
import { SqlEditor } from "../../components/SqlEditor";
import { StagePipelineDag } from "../../components/StagePipelineDag";
import { ResultGridAndChart } from "../../components/ResultGridAndChart";
import {
  compilePipeSql,
  formatPipeSql,
  rewritePipeSql,
  type CompileResponse,
} from "../../engine/pipesqlWasm";
import { dataEngine, type QueryResult } from "../../engine/duckdbEngine";
import type { ThemeMode } from "../../lib/theme";

interface PipeSqlTabProps {
  theme: ThemeMode;
  pipesqlReady: boolean;
  duckReady: boolean;
  queryOverride?: string | null;
  onClearOverride?: () => void;
}

const PRESETS: { id: string; label: string; src: "databricks" | "googlesql"; sql: string }[] = [
  {
    id: "telemetry",
    label: "Agent Telemetry Rollup",
    src: "databricks",
    sql: `FROM telemetry_events
|> WHERE verdict = 'PASS' AND latency_ms > 5
|> EXTEND round(latency_ms / 1000.0, 4) AS latency_sec
|> AGGREGATE count(*) AS events, round(avg(latency_ms), 1) AS avg_ms, sum(tokens_used) AS tokens GROUP BY agent_id
|> ORDER BY events DESC`,
  },
  {
    id: "icegauge",
    label: "Query Real Icegauge R2 vs S3",
    src: "databricks",
    sql: `FROM icegauge_outcomes
|> WHERE status = 'Pass'
|> AGGREGATE count(*) AS passed_checks, round(avg(p50_ms), 1) AS avg_p50_ms GROUP BY engine, catalog_backend
|> ORDER BY catalog_backend, passed_checks DESC`,
  },
  {
    id: "commerce",
    label: "Order Revenue by Region",
    src: "databricks",
    sql: `FROM commerce_orders
|> WHERE status = 'CAPTURED'
|> AGGREGATE round(sum(amount_usd), 2) AS gross_usd, round(avg(margin_pct), 1) AS avg_margin, count(*) AS orders GROUP BY region, tier
|> ORDER BY gross_usd DESC`,
  },
  {
    id: "rename",
    label: "GoogleSQL RENAME (Auto-Fix)",
    src: "databricks",
    sql: `FROM telemetry_events
|> WHERE verdict = 'PASS'
|> RENAME latency_ms AS duration_ms
|> AGGREGATE count(*) AS n, round(avg(duration_ms), 1) AS avg_duration GROUP BY region
|> ORDER BY avg_duration DESC`,
  },
  {
    id: "security",
    label: "High-Risk Gateway Traces",
    src: "databricks",
    sql: `FROM gateway_traces
|> WHERE risk_score >= 70 OR decision = 'DENY'
|> AGGREGATE count(*) AS alerts, round(avg(risk_score), 1) AS avg_risk, sum(payload_bytes) AS bytes_out GROUP BY principal, decision
|> ORDER BY alerts DESC`,
  },
];

export function PipeSqlTab({
  theme,
  pipesqlReady,
  duckReady,
  queryOverride,
  onClearOverride,
}: PipeSqlTabProps) {
  const [sql, setSql] = useState(PRESETS[0].sql);
  const [srcDialect, setSrcDialect] = useState<"databricks" | "googlesql">("databricks");
  const [tgtDialect, setTgtDialect] = useState<"datafusion" | "duckdb" | "ansi">("duckdb");
  const [compiled, setCompiled] = useState<CompileResponse | null>(null);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [execError, setExecError] = useState<string | null>(null);
  const [inspectMode, setInspectMode] = useState<"results" | "sql" | "formatted" | "ast">("results");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (queryOverride) {
      setSql(queryOverride);
      onClearOverride?.();
    }
  }, [queryOverride, onClearOverride]);

  async function runQuery(inputSql = sql, src = srcDialect, tgt = tgtDialect) {
    setExecError(null);
    if (!pipesqlReady) return;

    const comp = compilePipeSql(inputSql, src, tgt, true);
    setCompiled(comp);
    if (!comp.ok) {
      setExecError(comp.error ?? "Pipe SQL validation error.");
      return;
    }

    // DuckDB-WASM always executes DuckDB-lowered SQL even if the user is inspecting DataFusion/ANSI output.
    const execComp = tgt === "duckdb" ? comp : compilePipeSql(inputSql, src, "duckdb", false);
    if (!execComp.ok || !execComp.sql) {
      setExecError(execComp.error ?? "Could not lower query for DuckDB execution.");
      return;
    }

    try {
      const res = await dataEngine.runSql(execComp.sql);
      setResult(res);
    } catch (err) {
      setExecError(err instanceof Error ? err.message : String(err));
    }
  }

  // Re-compile live on edit for instant AST DAG + diagnostics
  useEffect(() => {
    if (!pipesqlReady) return;
    const comp = compilePipeSql(sql, srcDialect, tgtDialect, true);
    setCompiled(comp);
  }, [sql, srcDialect, tgtDialect, pipesqlReady]);

  // Execute once both engines are ready on initial load
  useEffect(() => {
    if (pipesqlReady && duckReady && !result) {
      void runQuery();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pipesqlReady, duckReady]);

  function handleFormat() {
    const res = formatPipeSql(sql);
    if (res.ok && res.formatted) {
      setSql(res.formatted);
    }
  }

  function handleAutofix() {
    const res = rewritePipeSql(sql, "databricks");
    if (res.ok && res.rewritten) {
      setSql(res.rewritten);
      void runQuery(res.rewritten, "databricks", tgtDialect);
    }
  }

  function copyCompiled() {
    const txt =
      inspectMode === "ast"
        ? compiled?.ast_json ?? ""
        : inspectMode === "formatted"
        ? compiled?.formatted ?? ""
        : compiled?.sql ?? "";
    navigator.clipboard?.writeText(txt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Studio Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b hairline bg-[var(--surface-alt)] px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void runQuery()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold text-white cursor-pointer hover:opacity-90"
            style={{ backgroundColor: "var(--accent)" }}
          >
            <Play size={12} fill="currentColor" />
            <span>Run</span>
            <kbd className="font-mono-data text-[10px] opacity-80 ml-0.5">⌘↵</kbd>
          </button>

          <select
            value={srcDialect}
            onChange={(e) => setSrcDialect(e.target.value as "databricks" | "googlesql")}
            className="border hairline bg-[var(--surface)] px-2 py-1 font-mono-data text-[11.5px] text-[var(--ink)]"
          >
            <option value="databricks">Source: Databricks SQL</option>
            <option value="googlesql">Source: GoogleSQL</option>
          </select>

          <select
            value={tgtDialect}
            onChange={(e) => setTgtDialect(e.target.value as "datafusion" | "duckdb" | "ansi")}
            className="border hairline bg-[var(--surface)] px-2 py-1 font-mono-data text-[11.5px] text-[var(--ink)]"
          >
            <option value="duckdb">Target: DuckDB</option>
            <option value="datafusion">Target: DataFusion</option>
            <option value="ansi">Target: ANSI</option>
          </select>

          <button
            type="button"
            onClick={handleFormat}
            className="inline-flex items-center gap-1 border hairline bg-[var(--surface)] px-2.5 py-1 font-mono-data text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
          >
            <AlignLeft size={12} />
            Format |&gt;
          </button>

          {compiled?.can_autofix && (
            <button
              type="button"
              onClick={handleAutofix}
              className="inline-flex items-center gap-1 border px-2.5 py-1 font-mono-data text-[11px] font-semibold cursor-pointer"
              style={{
                borderColor: "var(--teal)",
                backgroundColor: "var(--teal-soft)",
                color: "var(--teal)",
              }}
            >
              <Wand2 size={12} />
              Auto-Fix for Databricks
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 font-mono-data text-[11px]">
          {compiled?.ok ? (
            <span style={{ color: "var(--teal)" }}>
              ✓ valid {srcDialect} · {compiled.elapsed_ms.toFixed(2)} ms
            </span>
          ) : compiled ? (
            <span style={{ color: "var(--crimson)" }}>✗ dialect / parse error</span>
          ) : null}
        </div>
      </div>

      {/* Presets strip */}
      <div className="flex flex-wrap items-center gap-1.5 border-b hairline bg-[var(--surface)] px-4 py-1.5">
        <span className="font-mono-data text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)] mr-1">
          Presets:
        </span>
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setSrcDialect(p.src);
              setSql(p.sql);
              void runQuery(p.sql, p.src, tgtDialect);
            }}
            className="border hairline bg-[var(--surface-alt)] px-2 py-0.5 font-mono-data text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--accent)] transition-colors cursor-pointer"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* CodeMirror 6 Editor */}
      <div className="bg-[var(--code-bg)] border-b hairline">
        <SqlEditor
          value={sql}
          onChange={setSql}
          onExecute={() => void runQuery()}
          theme={theme}
          height={210}
        />
      </div>

      {/* Real Rust WASM validation warning banner with 1-click Auto-Fix */}
      {compiled && !compiled.ok && (
        <div
          className="border-b hairline px-4 py-2.5 flex flex-wrap items-start justify-between gap-3 font-mono-data text-[11.5px]"
          style={{ backgroundColor: "var(--crimson-soft)", color: "var(--crimson)" }}
        >
          <pre className="m-0 whitespace-pre-wrap leading-relaxed">{compiled.error}</pre>
          {compiled.can_autofix && (
            <button
              type="button"
              onClick={handleAutofix}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-white font-semibold cursor-pointer"
              style={{ backgroundColor: "var(--teal)" }}
            >
              <Sparkles size={12} />
              Apply Databricks Rewrite
            </button>
          )}
        </div>
      )}

      {/* Visual AST Stage Pipeline DAG */}
      <StagePipelineDag
        baseSummary={compiled?.base_summary ?? ""}
        stages={compiled?.stages ?? []}
        compileMs={compiled?.elapsed_ms ?? 0}
        ok={compiled?.ok ?? false}
      />

      {/* Output Tabs */}
      <div className="flex items-center justify-between border-y hairline bg-[var(--surface)] px-4">
        <div className="flex items-center">
          {(
            [
              { id: "results", label: "Live Results & Chart", icon: Play },
              { id: "sql", label: `Compiled SQL (${tgtDialect})`, icon: Code2 },
              { id: "formatted", label: "Formatted |>", icon: AlignLeft },
              { id: "ast", label: "AST JSON", icon: FileJson },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setInspectMode(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 font-mono-data text-[11.5px] border-b-2 cursor-pointer transition-colors ${
                inspectMode === t.id
                  ? "text-[var(--ink)] font-semibold"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)] border-transparent"
              }`}
              style={{
                borderBottomColor: inspectMode === t.id ? "var(--accent)" : "transparent",
              }}
            >
              <t.icon size={12} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {inspectMode !== "results" && (
          <button
            type="button"
            onClick={copyCompiled}
            className="inline-flex items-center gap-1 border hairline bg-[var(--surface-alt)] px-2 py-1 font-mono-data text-[10.5px] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
          >
            {copied ? <Check size={11} style={{ color: "var(--teal)" }} /> : <Copy size={11} />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        )}
      </div>

      {/* Output Panel */}
      <div className="flex-1 bg-[var(--surface)] min-h-[300px]">
        {inspectMode === "results" && (
          <ResultGridAndChart result={result} theme={theme} error={execError} defaultView="split" />
        )}
        {inspectMode === "sql" && (
          <pre className="p-5 m-0 font-mono-data text-[12.5px] leading-[1.65] text-[var(--code-ink)] bg-[var(--code-bg)] min-h-[300px] overflow-auto">
            {compiled?.sql ?? compiled?.error ?? "—"}
          </pre>
        )}
        {inspectMode === "formatted" && (
          <pre className="p-5 m-0 font-mono-data text-[12.5px] leading-[1.65] text-[var(--code-ink)] bg-[var(--code-bg)] min-h-[300px] overflow-auto">
            {compiled?.formatted ?? compiled?.error ?? "—"}
          </pre>
        )}
        {inspectMode === "ast" && (
          <pre className="p-5 m-0 font-mono-data text-[11.5px] leading-[1.55] text-[var(--code-ink)] bg-[var(--code-bg)] max-h-[420px] overflow-auto">
            {compiled?.ast_json ?? "—"}
          </pre>
        )}
      </div>
    </div>
  );
}
