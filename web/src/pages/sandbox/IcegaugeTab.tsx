import { useMemo, useState } from "react";
import { X, ArrowUpRight, Search } from "lucide-react";
import { EChart } from "../../components/EChart";
import icegaugeR2 from "../../data/icegauge-r2.json";
import icegaugeS3 from "../../data/icegauge-s3.json";
import { getChartPalette, type ThemeMode } from "../../lib/theme";

interface IcegaugeTabProps {
  theme: ThemeMode;
}

interface Outcome {
  check_id: string;
  suite: string;
  engine: string;
  engine_version: string;
  status: string;
  p50_ms?: number | null;
  p95_ms?: number | null;
  http_status?: number | null;
  error_model?: unknown;
  stderr_excerpt?: string | null;
  notes?: string | null;
}

export function IcegaugeTab({ theme }: IcegaugeTabProps) {
  const palette = getChartPalette(theme);
  const [mode, setMode] = useState<"r2" | "s3" | "diff">("r2");
  const [suiteFilter, setSuiteFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<{ outcome: Outcome; other?: Outcome; backend: string } | null>(null);

  const dataset = mode === "s3" ? icegaugeS3 : icegaugeR2;
  const engines = dataset.engines.map((e) => e.engine);

  const { checks, suites, r2Map, s3Map, regressionCount } = useMemo(() => {
    const r2 = new Map<string, Outcome>();
    const s3 = new Map<string, Outcome>();
    const checkSet = new Map<string, string>();

    for (const o of icegaugeR2.outcomes as Outcome[]) {
      r2.set(`${o.check_id}|${o.engine}`, o);
      checkSet.set(o.check_id, o.suite);
    }
    for (const o of icegaugeS3.outcomes as Outcome[]) {
      s3.set(`${o.check_id}|${o.engine}`, o);
      checkSet.set(o.check_id, o.suite);
    }

    let regressions = 0;
    for (const [key, r2Out] of r2.entries()) {
      const s3Out = s3.get(key);
      if (r2Out.status === "Pass" && s3Out && s3Out.status === "Fail") regressions += 1;
    }

    const list = [...checkSet.entries()].map(([id, suite]) => ({ id, suite }));
    const suiteList = [...new Set(list.map((c) => c.suite))];
    return { checks: list, suites: suiteList, r2Map: r2, s3Map: s3, regressionCount: regressions };
  }, []);

  const filteredChecks = checks.filter((c) => {
    if (suiteFilter !== "ALL" && c.suite !== suiteFilter) return false;
    if (search.trim() && !c.id.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const latencyChartOption = useMemo(() => {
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
        right: 8,
        textStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      grid: { left: 48, right: 16, top: 30, bottom: 26 },
      xAxis: {
        type: "category",
        data: engines,
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { color: palette.secondary, fontFamily: "JetBrains Mono", fontSize: 10.5 },
      },
      yAxis: {
        type: "value",
        name: "ms",
        nameTextStyle: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 9.5 },
        splitLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.muted, fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      series: [
        {
          name: "Pass",
          type: "bar",
          barMaxWidth: 24,
          data: dataset.engines.map((e) => e.p50_ms),
          itemStyle: { color: palette.teal },
        },
        {
          name: "R2 vs S3 Δ p50",
          type: "bar",
          barMaxWidth: 24,
          data: icegaugeR2.engines.map((e, i) => Number(Math.abs(icegaugeS3.engines[i].p50_ms - e.p50_ms).toFixed(1))),
          itemStyle: { color: palette.accent },
        },
      ],
    };
  }, [dataset, engines, palette]);

  function statusBadge(status: string) {
    if (status === "Pass") return { bg: "var(--teal-soft)", fg: "var(--teal)", text: "PASS" };
    if (status === "Fail") return { bg: "var(--crimson-soft)", fg: "var(--crimson)", text: "FAIL" };
    return { bg: "var(--amber-soft)", fg: "var(--amber)", text: "UNSUP" };
  }

  return (
    <div className="flex flex-col flex-1 overflow-auto bg-[var(--bg)] relative">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b hairline bg-[var(--surface-alt)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border hairline bg-[var(--surface)]">
            {(
              [
                { id: "r2", label: "Cloudflare R2 (41P / 3F)" },
                { id: "s3", label: "Workspace S3 (35P / 9F)" },
                { id: "diff", label: `R2 vs S3 Diff (${regressionCount} Regressions)` },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-3 py-1 font-mono-data text-[11px] cursor-pointer transition-colors ${
                  mode === m.id
                    ? "bg-[var(--btn-ink-bg)] text-[var(--btn-ink-fg)] font-semibold"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <select
            value={suiteFilter}
            onChange={(e) => setSuiteFilter(e.target.value)}
            className="border hairline bg-[var(--surface)] px-2 py-1 font-mono-data text-[11px] text-[var(--ink)]"
          >
            <option value="ALL">All Suites ({checks.length})</option>
            {suites.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter check_id…"
              className="border hairline bg-[var(--surface)] pl-7 pr-2 py-1 font-mono-data text-[11px] text-[var(--ink)] w-[160px]"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 font-mono-data text-[11px]">
          <a
            href="https://icegauge.localhouse.dev/reports/databricks-uc-results.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[var(--ink-secondary)] hover:text-[var(--ink)]"
          >
            Raw JSON <ArrowUpRight size={11} />
          </a>
          <a
            href="https://icegauge.localhouse.dev/reports/databricks-r2-vs-s3-diff.html"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[var(--cobalt)] hover:underline"
          >
            Standalone Diff <ArrowUpRight size={11} />
          </a>
        </div>
      </div>

      {/* Latency summary bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b hairline bg-[var(--surface)]">
        <div className="lg:col-span-5 grid grid-cols-2 divide-x divide-y hairline border-b lg:border-b-0 lg:border-r">
          {dataset.engines.map((e) => (
            <div key={e.engine} className="px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="font-mono-data text-[11.5px] font-semibold text-[var(--ink)]">{e.engine}</span>
                <span className="font-mono-data text-[10px] text-[var(--ink-muted)]">{e.engine_version.split(" ")[0]}</span>
              </div>
              <div className="font-mono-data text-[11px] mt-1 flex items-center gap-2">
                <span style={{ color: "var(--teal)" }}>{e.pass}P</span>
                <span style={{ color: e.fail > 0 ? "var(--crimson)" : "var(--ink-muted)" }}>{e.fail}F</span>
                <span style={{ color: "var(--amber)" }}>{e.unsupported}U</span>
                <span className="ml-auto text-[var(--ink-muted)]">{e.p50_ms.toFixed(0)}ms</span>
              </div>
            </div>
          ))}
        </div>
        <div className="lg:col-span-7 px-4 py-2">
          <EChart option={latencyChartOption} height={140} />
        </div>
      </div>

      {/* Interactive 17×4 Matrix Heatmap */}
      <div className="flex-1 overflow-auto p-4">
        <div className="border hairline bg-[var(--surface)] overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="bg-[var(--surface-alt)] border-b hairline sticky top-0 z-10">
              <tr className="font-mono-data text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                <th className="px-4 py-2.5">Suite / Check ID</th>
                {engines.map((eng) => (
                  <th key={eng} className="px-3 py-2.5 text-center w-[160px]">
                    {eng}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredChecks.map((chk) => (
                <tr key={chk.id} className="data-row border-b hairline last:border-b-0">
                  <td className="px-4 py-2.5">
                    <div className="font-mono-data text-[12px] font-medium text-[var(--ink)]">{chk.id}</div>
                    <div className="font-mono-data text-[9.5px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">{chk.suite}</div>
                  </td>
                  {engines.map((eng) => {
                    const r2Out = r2Map.get(`${chk.id}|${eng}`);
                    const s3Out = s3Map.get(`${chk.id}|${eng}`);
                    const primary = mode === "s3" ? s3Out : r2Out;
                    if (!primary) return <td key={eng} className="px-3 py-2 text-center font-mono-data text-[11px] text-[var(--ink-muted)]">—</td>;

                    if (mode === "diff" && r2Out && s3Out) {
                      const isReg = r2Out.status === "Pass" && s3Out.status === "Fail";
                      const same = r2Out.status === s3Out.status;
                      return (
                        <td key={eng} className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => setSelected({ outcome: s3Out, other: r2Out, backend: "R2 → S3 Diff" })}
                            className="w-full px-2 py-1.5 font-mono-data text-[10.5px] border cursor-pointer transition-opacity hover:opacity-80"
                            style={{
                              backgroundColor: isReg ? "var(--crimson-soft)" : same ? "var(--surface-alt)" : "var(--amber-soft)",
                              color: isReg ? "var(--crimson)" : same ? "var(--ink-muted)" : "var(--amber)",
                              borderColor: isReg ? "var(--crimson)" : "var(--line)",
                            }}
                          >
                            {isReg ? "PASS → FAIL" : `${r2Out.status.slice(0, 1)} → ${s3Out.status.slice(0, 1)}`}
                            <span className="ml-1 opacity-75">
                              {((s3Out.p50_ms ?? 0) - (r2Out.p50_ms ?? 0) >= 0 ? "+" : "")}
                              {((s3Out.p50_ms ?? 0) - (r2Out.p50_ms ?? 0)).toFixed(0)}ms
                            </span>
                          </button>
                        </td>
                      );
                    }

                    const st = statusBadge(primary.status);
                    return (
                      <td key={eng} className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            setSelected({
                              outcome: primary,
                              other: mode === "s3" ? r2Out : s3Out,
                              backend: mode === "s3" ? "Workspace S3" : "Cloudflare R2",
                            })
                          }
                          className="w-full px-2 py-1.5 font-mono-data text-[10.5px] font-semibold cursor-pointer border border-transparent hover:border-[var(--line-strong)] transition-colors"
                          style={{ backgroundColor: st.bg, color: st.fg }}
                        >
                          {st.text} · {(primary.p50_ms ?? 0).toFixed(0)}ms
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-2 font-mono-data text-[10.5px] text-[var(--ink-muted)]">
          Click any matrix cell to inspect the exact HTTP status, scrubbed ErrorModel JSON, and engine diagnostic excerpt.
        </div>
      </div>

      {/* Evidence Drawer */}
      {selected && (
        <div
          className="fixed inset-y-0 right-0 z-50 w-full max-w-[460px] border-l hairline bg-[var(--surface)] flex flex-col"
          style={{ boxShadow: "var(--shadow-popover)" }}
        >
          <div className="flex items-center justify-between border-b hairline bg-[var(--surface-alt)] px-5 py-3">
            <div>
              <div className="font-mono-data text-[12px] font-semibold text-[var(--ink)]">{selected.outcome.check_id}</div>
              <div className="font-mono-data text-[10px] text-[var(--ink-muted)]">
                {selected.outcome.engine} · {selected.backend}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          <div className="p-5 overflow-auto flex-1 space-y-4 font-mono-data text-[11.5px]">
            <div className="grid grid-cols-3 border hairline divide-x hairline bg-[var(--surface-alt)]">
              <div className="p-3">
                <div className="text-[9.5px] text-[var(--ink-muted)] uppercase">Status</div>
                <div className="font-semibold mt-0.5">{selected.outcome.status}</div>
              </div>
              <div className="p-3">
                <div className="text-[9.5px] text-[var(--ink-muted)] uppercase">HTTP</div>
                <div className="font-semibold mt-0.5">{selected.outcome.http_status || "—"}</div>
              </div>
              <div className="p-3">
                <div className="text-[9.5px] text-[var(--ink-muted)] uppercase">p50 / p95</div>
                <div className="font-semibold mt-0.5">
                  {(selected.outcome.p50_ms ?? 0).toFixed(0)} / {(selected.outcome.p95_ms ?? 0).toFixed(0)}
                </div>
              </div>
            </div>

            {selected.outcome.notes && (
              <div>
                <div className="text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)] mb-1">Notes</div>
                <div className="border hairline bg-[var(--code-bg)] p-3 text-[var(--ink)]">{selected.outcome.notes}</div>
              </div>
            )}

            {selected.outcome.stderr_excerpt && (
              <div>
                <div className="text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)] mb-1">Diagnostic Excerpt</div>
                <pre className="border hairline bg-[var(--code-bg)] p-3 m-0 whitespace-pre-wrap text-[var(--ink-secondary)]">
                  {selected.outcome.stderr_excerpt}
                </pre>
              </div>
            )}

            {Boolean(selected.outcome.error_model) && (
              <div>
                <div className="text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)] mb-1">Scrubbed ErrorModel JSON</div>
                <pre className="border hairline bg-[var(--code-bg)] p-3 m-0 overflow-auto text-[10.5px] text-[var(--ink-secondary)]">
                  {JSON.stringify(selected.outcome.error_model, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
