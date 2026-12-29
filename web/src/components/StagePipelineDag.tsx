import { ArrowRight } from "lucide-react";
import type { StageInfo } from "../engine/pipesqlWasm";

interface StagePipelineDagProps {
  baseSummary: string;
  stages: StageInfo[];
  compileMs: number;
  ok: boolean;
}

function stageAccent(op: string): { color: string; bg: string; kind: string } {
  switch (op.toUpperCase()) {
    case "WHERE":
    case "DISTINCT":
      return { color: "var(--cobalt)", bg: "var(--cobalt-soft)", kind: "FILTER" };
    case "AGGREGATE":
    case "PIVOT":
    case "UNPIVOT":
      return { color: "var(--accent)", bg: "var(--accent-soft)", kind: "AGG" };
    case "EXTEND":
    case "SET":
    case "DROP":
    case "RENAME":
    case "WINDOW":
      return { color: "var(--teal)", bg: "var(--teal-soft)", kind: "TRANSFORM" };
    case "ORDER BY":
    case "LIMIT":
    case "TABLESAMPLE":
      return { color: "var(--amber)", bg: "var(--amber-soft)", kind: "SLICE" };
    default:
      return { color: "var(--ink-secondary)", bg: "var(--surface-alt)", kind: "OP" };
  }
}

export function StagePipelineDag({
  baseSummary,
  stages,
  compileMs,
  ok,
}: StagePipelineDagProps) {
  if (!baseSummary && stages.length === 0) {
    return null;
  }

  return (
    <div className="border-t hairline bg-[var(--surface-alt)] px-4 py-2.5">
      <div className="flex items-center justify-between gap-3 mb-2">
        <span className="font-mono-data text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          AST Pipeline Graph · {stages.length} stage{stages.length === 1 ? "" : "s"}
        </span>
        <span className="font-mono-data text-[10px] text-[var(--ink-muted)]">
          {ok ? `compiled in ${compileMs.toFixed(2)} ms` : "validation paused"}
        </span>
      </div>

      <div className="flex items-stretch gap-1.5 overflow-x-auto pb-1">
        <div className="flex shrink-0 flex-col justify-between border hairline bg-[var(--surface)] px-2.5 py-1.5 min-w-[130px] max-w-[200px]">
          <span className="font-mono-data text-[9px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
            BASE · FROM
          </span>
          <span className="font-mono-data text-[11px] text-[var(--ink)] truncate mt-0.5">
            {baseSummary.replace(/^FROM\s+/i, "") || "relation"}
          </span>
        </div>

        {stages.map((st) => {
          const style = stageAccent(st.op);
          return (
            <div key={st.index} className="flex items-center gap-1.5 shrink-0">
              <ArrowRight size={12} className="text-[var(--ink-muted)] shrink-0" />
              <div
                className="flex flex-col justify-between border px-2.5 py-1.5 min-w-[120px] max-w-[210px] bg-[var(--surface)]"
                style={{
                  borderColor: "var(--line)",
                  borderLeftWidth: "3px",
                  borderLeftColor: style.color,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-mono-data text-[10px] font-semibold tracking-tight"
                    style={{ color: style.color }}
                  >
                    |{">"} {st.op}
                  </span>
                  <span
                    className="font-mono-data text-[8px] px-1 py-0.2 uppercase"
                    style={{ color: style.color, backgroundColor: style.bg }}
                  >
                    {style.kind}
                  </span>
                </div>
                <span className="font-mono-data text-[10.5px] text-[var(--ink-secondary)] truncate mt-0.5">
                  {st.summary}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
