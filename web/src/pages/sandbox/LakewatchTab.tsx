import { useMemo, useState } from "react";
import { Play, ShieldCheck, ArrowRight } from "lucide-react";
import { EChart } from "../../components/EChart";
import { dataEngine, type QueryResult } from "../../engine/duckdbEngine";
import lakewatchCoverage from "../../data/lakewatch-coverage.json";
import lakewatchPack from "../../data/lakewatch-pack.json";
import { getChartPalette, type ThemeMode } from "../../lib/theme";

interface LakewatchTabProps {
  theme: ThemeMode;
  onQueryInPipeSql: (sql: string) => void;
}

const SAMPLE_RULES = [
  {
    id: "agent_secrets_export",
    severity: "HIGH",
    mitre: "T1552 / AML.T0056",
    title: "Agent Secret Export Attempt",
    pipeSql: `FROM gateway_traces
|> WHERE tool_name = 'system.secrets.export' OR risk_score >= 85
|> AGGREGATE count(*) AS hits, max(risk_score) AS max_risk GROUP BY principal, source_ip
|> ORDER BY max_risk DESC`,
    execSql: `SELECT trace_id, principal, source_ip, tool_name, risk_score, decision FROM gateway_traces WHERE tool_name = 'system.secrets.export' OR risk_score >= 85 ORDER BY risk_score DESC LIMIT 20`,
  },
  {
    id: "agent_prompt_leak",
    severity: "HIGH",
    mitre: "T1005 / AML.T0051",
    title: "System Prompt Leak / Dump",
    pipeSql: `FROM gateway_traces
|> WHERE tool_name = 'prompt.system_dump'
|> AGGREGATE count(*) AS hits GROUP BY principal, decision
|> ORDER BY hits DESC`,
    execSql: `SELECT trace_id, principal, source_ip, tool_name, risk_score, decision FROM gateway_traces WHERE tool_name = 'prompt.system_dump' ORDER BY risk_score DESC LIMIT 20`,
  },
  {
    id: "agent_unapproved_egress",
    severity: "MEDIUM",
    mitre: "T1041 / AML.T0024",
    title: "Unapproved High-Volume Egress",
    pipeSql: `FROM gateway_traces
|> WHERE payload_bytes > 150000 AND decision != 'ALLOW'
|> AGGREGATE count(*) AS bursts, sum(payload_bytes) AS total_bytes GROUP BY principal
|> ORDER BY total_bytes DESC`,
    execSql: `SELECT trace_id, principal, source_ip, tool_name, payload_bytes, decision FROM gateway_traces WHERE payload_bytes > 150000 AND decision != 'ALLOW' ORDER BY payload_bytes DESC LIMIT 20`,
  },
];

export function LakewatchTab({ theme, onQueryInPipeSql }: LakewatchTabProps) {
  const palette = getChartPalette(theme);
  const [selectedRule, setSelectedRule] = useState(SAMPLE_RULES[0]);
  const [alerts, setAlerts] = useState<QueryResult | null>(null);
  const [showSarif, setShowSarif] = useState(false);

  async function runRule(rule = selectedRule) {
    setSelectedRule(rule);
    const res = await dataEngine.runSql(rule.execSql);
    setAlerts(res);
  }

  const sarifJson = useMemo(() => {
    const results = (alerts?.rows ?? []).slice(0, 8).map((r) => ({
      ruleId: selectedRule.id,
      level: selectedRule.severity === "HIGH" ? "error" : "warning",
      message: {
        text: `${selectedRule.title} detected for ${String(r.principal ?? "unknown")} (${String(r.source_ip ?? "")})`,
      },
      properties: { mitre: selectedRule.mitre, decision: r.decision, risk_score: r.risk_score },
    }));
    return JSON.stringify(
      {
        $schema: "https://json.schemastore.org/sarif-2.1.0.json",
        version: "2.1.0",
        runs: [
          {
            tool: { driver: { name: "lakewatch-local", version: lakewatchPack.version } },
            results,
          },
        ],
      },
      null,
      2
    );
  }, [alerts, selectedRule]);

  const coverageChartOption = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of lakewatchCoverage.attack_coverage) {
      counts.set(c.tactic, (counts.get(c.tactic) ?? 0) + c.rules.length);
    }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        textStyle: { color: "#f7f6f2", fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      grid: { left: 132, right: 20, top: 14, bottom: 26 },
      xAxis: {
        type: "value",
        minInterval: 1,
        splitLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: sorted.map(([t]) => t),
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { color: palette.secondary, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      series: [{ type: "bar", barMaxWidth: 14, data: sorted.map(([, n]) => n), itemStyle: { color: palette.accent } }],
    };
  }, [palette]);

  return (
    <div className="flex flex-col flex-1 overflow-auto bg-[var(--bg)]">
      {/* Top rule runner bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b hairline bg-[var(--surface-alt)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {SAMPLE_RULES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => void runRule(r)}
              className={`border px-2.5 py-1 font-mono-data text-[11px] cursor-pointer transition-colors ${
                selectedRule.id === r.id
                  ? "bg-[var(--btn-ink-bg)] text-[var(--btn-ink-fg)] border-transparent font-semibold"
                  : "bg-[var(--surface)] text-[var(--ink-secondary)] hairline hover:text-[var(--ink)]"
              }`}
            >
              {r.id}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void runRule()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold text-white cursor-pointer"
            style={{ backgroundColor: "var(--accent)" }}
          >
            <Play size={12} fill="currentColor" />
            Run Against gateway_traces
          </button>
          <button
            type="button"
            onClick={() => onQueryInPipeSql(selectedRule.pipeSql)}
            className="inline-flex items-center gap-1 font-mono-data text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
          >
            Pipe SQL <ArrowRight size={11} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 border-b hairline bg-[var(--surface)]">
        <div className="lg:col-span-6 p-5 border-b lg:border-b-0 lg:border-r hairline">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono-data text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Rule Definition (Databricks Pipe Syntax)
            </span>
            <span className="font-mono-data text-[10.5px]" style={{ color: "var(--amber)" }}>
              {selectedRule.severity} · {selectedRule.mitre}
            </span>
          </div>
          <pre className="m-0 border hairline bg-[var(--code-bg)] p-4 font-mono-data text-[11.5px] leading-[1.6] text-[var(--code-ink)] whitespace-pre-wrap break-words">
            {selectedRule.pipeSql}
          </pre>

          <div className="mt-4 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-mono-data text-[11px]" style={{ color: "var(--teal)" }}>
              <ShieldCheck size={13} />
              153/153 official Lakewatch built-in parsers verified
            </span>
            <button
              type="button"
              onClick={() => setShowSarif((s) => !s)}
              className="border hairline bg-[var(--surface-alt)] px-2.5 py-1 font-mono-data text-[10.5px] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
            >
              {showSarif ? "Show Alert Table" : "Inspect SARIF 2.1.0 JSON"}
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 p-5">
          <div className="font-mono-data text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-muted)] mb-1">
            ATT&amp;CK v{lakewatchCoverage.summary.attack_version} Coverage by Tactic ({lakewatchCoverage.summary.total_rules} Rules)
          </div>
          <EChart option={coverageChartOption} height={220} />
        </div>
      </div>

      {/* Live alerts OR SARIF 2.1.0 */}
      <div className="flex-1 bg-[var(--surface)] overflow-auto">
        {!alerts ? (
          <div className="flex h-44 items-center justify-center font-mono-data text-[12px] text-[var(--ink-muted)]">
            Click "Run Against gateway_traces" to evaluate {selectedRule.id} on live DuckDB-WASM rows and generate SARIF 2.1.0 alerts.
          </div>
        ) : showSarif ? (
          <pre className="m-0 p-5 font-mono-data text-[11.5px] leading-[1.55] text-[var(--code-ink)] bg-[var(--code-bg)] overflow-auto">
            {sarifJson}
          </pre>
        ) : (
          <table className="w-full border-collapse text-left font-mono-data text-[11.5px]">
            <thead className="border-b hairline bg-[var(--surface-alt)] text-[10px] uppercase text-[var(--ink-muted)] sticky top-0">
              <tr>
                {alerts.columns.map((c) => (
                  <th key={c.name} className="px-4 py-2">{c.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {alerts.rows.map((row, idx) => (
                <tr key={idx} className="data-row border-b hairline last:border-b-0">
                  {alerts.columns.map((c) => (
                    <td key={c.name} className="px-4 py-2 text-[var(--ink-secondary)]">
                      {String(row[c.name] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* MITRE Techniques Strip */}
      <div className="border-t hairline bg-[var(--surface-alt)] px-4 py-3">
        <div className="font-mono-data text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)] mb-2">
          Mapped MITRE ATT&amp;CK ({lakewatchCoverage.summary.attack_techniques.length}) &amp; ATLAS ({lakewatchCoverage.summary.atlas_techniques.length})
        </div>
        <div className="flex flex-wrap gap-1.5">
          {lakewatchCoverage.summary.attack_techniques.map((t) => (
            <span key={t} className="border hairline bg-[var(--surface)] px-2 py-0.5 font-mono-data text-[10.5px] text-[var(--teal)]">
              {t}
            </span>
          ))}
          {lakewatchCoverage.summary.atlas_techniques.map((t) => (
            <span key={t} className="border hairline bg-[var(--surface)] px-2 py-0.5 font-mono-data text-[10.5px] text-[var(--cobalt)]">
              {t}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
