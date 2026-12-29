import { useState } from "react";
import { ShieldCheck, Lock, ArrowRight } from "lucide-react";
import { dataEngine } from "../../engine/duckdbEngine";

interface OpenSharingTabProps {
  onQueryTable: (sql: string) => void;
}

const SAMPLE_SKILL = `---
name: lakehouse-triage
version: 1.0.0
description: Run offline DuckDB + Pipe SQL diagnostics against shared Delta tables.
permissions:
  - read:agent_hub.core.*
---

# Lakehouse Triage Skill
Use \`opensharing query\` to pull snapshots into Arrow RecordBatches with zero JVM overhead.`;

export function OpenSharingTab({ onQueryTable }: OpenSharingTabProps) {
  const tables = dataEngine.getTableCatalog();
  const [selectedTable, setSelectedTable] = useState(tables[0].name);
  const [verified, setVerified] = useState(false);

  const active = tables.find((t) => t.name === selectedTable) ?? tables[0];

  const protocolPayload = {
    protocol: { minReaderVersion: 3, minWriterVersion: 7, readerFeatures: ["deletionVectors", "columnMapping"] },
    metaData: {
      id: `lh-share-${active.name}`,
      name: active.fullName,
      format: { provider: "parquet" },
      partitionColumns: [],
      configuration: { "delta.columnMapping.mode": "name", "delta.enableDeletionVectors": "true" },
      schemaString: JSON.stringify({
        type: "struct",
        fields: active.columns.map((c) => ({ name: c.name, type: c.type.toLowerCase(), nullable: c.nullable })),
      }),
    },
    files: Array.from({ length: Math.min(active.files, 3) }, (_, i) => ({
      url: `https://r2.example.test/agent_hub/${active.name}/part-0000${i + 1}.snappy.parquet?X-Amz-Signature=<SCRUBBED>`,
      id: `dv-${i + 1}`,
      size: Math.round((active.rowCount / Math.max(active.files, 1)) * 168),
      deletionVector: i === 0 ? { storageType: "i", pathOrInlineDv: "z85:inline-roaring64" } : undefined,
    })),
  };

  return (
    <div className="flex flex-col flex-1 overflow-auto bg-[var(--bg)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b hairline bg-[var(--surface-alt)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-data text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
            Shared Table:
          </span>
          {tables.map((t) => (
            <button
              key={t.name}
              type="button"
              onClick={() => setSelectedTable(t.name)}
              className={`border px-2.5 py-1 font-mono-data text-[11px] cursor-pointer ${
                selectedTable === t.name
                  ? "bg-[var(--btn-ink-bg)] text-[var(--btn-ink-fg)] border-transparent font-semibold"
                  : "bg-[var(--surface)] text-[var(--ink-secondary)] hairline hover:text-[var(--ink)]"
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onQueryTable(`FROM ${active.name}\n|> LIMIT 25`)}
          className="inline-flex items-center gap-1 font-mono-data text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
        >
          <span>Query Snapshot in Pipe SQL</span>
          <ArrowRight size={12} />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0">
        <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r hairline bg-[var(--surface)] flex flex-col">
          <div className="flex flex-col gap-1 border-b hairline bg-[var(--surface-alt)] px-4 py-2.5 font-mono-data text-[11px]">
            <span className="text-[var(--ink)] font-semibold break-all">
              POST /shares/agent_hub/schemas/core/tables/{active.name}/query
            </span>
            <span style={{ color: "var(--teal)" }}>delta-sharing-capabilities: responseformat=delta</span>
          </div>
          <pre className="m-0 p-5 font-mono-data text-[11.5px] leading-[1.6] text-[var(--code-ink)] bg-[var(--code-bg)] flex-1 overflow-auto">
            {JSON.stringify(protocolPayload, null, 2)}
          </pre>
        </div>

        <div className="lg:col-span-5 bg-[var(--surface)] flex flex-col">
          <div className="flex items-center justify-between border-b hairline bg-[var(--surface-alt)] px-4 py-2">
            <span className="font-mono-data text-[11px] font-semibold text-[var(--ink)] inline-flex items-center gap-1.5">
              <Lock size={12} style={{ color: "var(--accent)" }} />
              Governed AgentSkill · opensharing.lock
            </span>
            <button
              type="button"
              onClick={() => setVerified(true)}
              className="border hairline-strong bg-[var(--surface)] px-2 py-0.5 font-mono-data text-[10.5px] text-[var(--ink)] hover:border-[var(--teal)] cursor-pointer"
            >
              Verify SHA-256
            </button>
          </div>
          <pre className="m-0 p-4 font-mono-data text-[11.5px] leading-[1.58] text-[var(--code-ink)] bg-[var(--code-bg)] border-b hairline whitespace-pre-wrap break-words">
            {SAMPLE_SKILL}
          </pre>
          <div className="p-4 font-mono-data text-[11px] space-y-2">
            <div className="flex justify-between border-b hairline pb-2">
              <span className="text-[var(--ink-muted)]">bundle</span>
              <span className="text-[var(--ink)]">agent_hub.core.lakehouse-triage</span>
            </div>
            <div className="flex justify-between border-b hairline pb-2">
              <span className="text-[var(--ink-muted)]">sha256</span>
              <span className="text-[var(--ink-secondary)]">9f2a8c14…d04b7e</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--ink-muted)]">lockfile</span>
              {verified ? (
                <span className="inline-flex items-center gap-1 font-semibold" style={{ color: "var(--teal)" }}>
                  <ShieldCheck size={13} /> INTEGRITY VERIFIED
                </span>
              ) : (
                <span className="text-[var(--ink-muted)]">click Verify SHA-256</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
