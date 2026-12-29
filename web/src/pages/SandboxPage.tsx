import { useEffect, useState } from "react";
import {
  Database,
  Code2,
  Activity,
  ShieldCheck,
  Radar,
  Share2,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { dataEngine, type TableMeta } from "../engine/duckdbEngine";
import { PipeSqlTab } from "./sandbox/PipeSqlTab";
import { ZerobusTab } from "./sandbox/ZerobusTab";
import { IcegaugeTab } from "./sandbox/IcegaugeTab";
import { LakewatchTab } from "./sandbox/LakewatchTab";
import { OpenSharingTab } from "./sandbox/OpenSharingTab";
import type { SandboxTab } from "../lib/routing";
import type { ThemeMode } from "../lib/theme";

interface SandboxPageProps {
  activeTab: SandboxTab;
  onTabChange: (tab: SandboxTab) => void;
  theme: ThemeMode;
  pipesqlReady: boolean;
  duckReady: boolean;
}

const TABS: { id: SandboxTab; label: string; icon: typeof Code2 }[] = [
  { id: "pipesql", label: "Pipe SQL + DuckDB", icon: Code2 },
  { id: "zerobus", label: "Zerobus Ingest", icon: Activity },
  { id: "icegauge", label: "Iceberg Conformance", icon: ShieldCheck },
  { id: "lakewatch", label: "Lakewatch Detections", icon: Radar },
  { id: "opensharing", label: "OpenSharing v2", icon: Share2 },
];

export function SandboxPage({
  activeTab,
  onTabChange,
  theme,
  pipesqlReady,
  duckReady,
}: SandboxPageProps) {
  const [railOpen, setRailOpen] = useState(true);
  const [catalog, setCatalog] = useState<TableMeta[]>(dataEngine.getTableCatalog());
  const [selectedTable, setSelectedTable] = useState<string>("telemetry_events");
  const [queryOverride, setQueryOverride] = useState<string | null>(null);

  useEffect(() => {
    return dataEngine.subscribe(() => {
      setCatalog(dataEngine.getTableCatalog());
    });
  }, []);

  function jumpToQuery(sql: string) {
    setQueryOverride(sql);
    onTabChange("pipesql");
  }

  const activeMeta = catalog.find((t) => t.name === selectedTable) ?? catalog[0];

  return (
    <div className="flex flex-1 min-h-[calc(100vh-56px)] overflow-hidden">
      {/* Left Catalog Rail */}
      {railOpen && (
        <aside className="hidden lg:flex w-[248px] shrink-0 flex-col border-r hairline bg-[var(--surface)] overflow-auto">
          <div className="flex items-center justify-between border-b hairline bg-[var(--surface-alt)] px-3 py-2">
            <span className="font-mono-data text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)] inline-flex items-center gap-1.5">
              <Database size={12} />
              Catalog · main
            </span>
            <button
              type="button"
              onClick={() => setRailOpen(false)}
              className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              aria-label="Collapse catalog"
            >
              <PanelLeftClose size={13} />
            </button>
          </div>

          <div className="p-2 space-y-1 border-b hairline">
            {catalog.map((t) => (
              <button
                key={t.name}
                type="button"
                onClick={() => setSelectedTable(t.name)}
                onDoubleClick={() => jumpToQuery(`FROM ${t.name}\n|> LIMIT 25`)}
                className={`w-full text-left px-2.5 py-2 border transition-colors cursor-pointer ${
                  selectedTable === t.name
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                    : "border-transparent hover:bg-[var(--surface-alt)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-data text-[11.5px] font-semibold text-[var(--ink)] truncate">
                    {t.name}
                  </span>
                  <span className="font-mono-data text-[9.5px] text-[var(--teal)] shrink-0">
                    v{t.deltaVersion}
                  </span>
                </div>
                <div className="font-mono-data text-[10px] text-[var(--ink-muted)] mt-0.5">
                  {t.rowCount.toLocaleString()} rows · {t.files} file{t.files === 1 ? "" : "s"}
                </div>
              </button>
            ))}
          </div>

          {/* Schema Inspector */}
          {activeMeta && (
            <div className="p-3 flex-1">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono-data text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                  Schema
                </span>
                <button
                  type="button"
                  onClick={() => jumpToQuery(`FROM ${activeMeta.name}\n|> LIMIT 25`)}
                  className="font-mono-data text-[10px] text-[var(--accent)] hover:underline cursor-pointer"
                >
                  SELECT →
                </button>
              </div>
              <div className="space-y-1">
                {activeMeta.columns.map((c) => (
                  <div
                    key={c.name}
                    className="flex items-center justify-between text-[11px] font-mono-data py-0.5 border-b hairline last:border-b-0"
                  >
                    <span className="text-[var(--ink-secondary)] truncate">{c.name}</span>
                    <span className="text-[9.5px] text-[var(--ink-muted)] shrink-0 ml-2">{c.type}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] leading-[1.45] text-[var(--ink-muted)]">
                {activeMeta.description}
              </p>
            </div>
          )}
        </aside>
      )}

      {/* Main Sandbox Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Sandbox Tab Bar */}
        <div className="flex items-center gap-1 overflow-x-auto border-b hairline bg-[var(--surface)] px-2">
          {!railOpen && (
            <button
              type="button"
              onClick={() => setRailOpen(true)}
              className="hidden lg:flex items-center justify-center p-2 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              aria-label="Open catalog"
            >
              <PanelLeftOpen size={14} />
            </button>
          )}
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 px-3.5 py-2.5 text-[12px] font-medium border-b-2 transition-colors cursor-pointer ${
                  active
                    ? "text-[var(--ink)] font-semibold"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)] border-transparent"
                }`}
                style={{
                  borderBottomColor: active ? "var(--accent)" : "transparent",
                }}
              >
                <t.icon size={13} style={{ color: active ? "var(--accent)" : undefined }} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab body */}
        <div className="flex flex-1 flex-col min-h-0">
          {activeTab === "pipesql" && (
            <PipeSqlTab
              theme={theme}
              pipesqlReady={pipesqlReady}
              duckReady={duckReady}
              queryOverride={queryOverride}
              onClearOverride={() => setQueryOverride(null)}
            />
          )}
          {activeTab === "zerobus" && <ZerobusTab theme={theme} onQueryTable={jumpToQuery} />}
          {activeTab === "icegauge" && <IcegaugeTab theme={theme} />}
          {activeTab === "lakewatch" && <LakewatchTab theme={theme} onQueryInPipeSql={jumpToQuery} />}
          {activeTab === "opensharing" && <OpenSharingTab onQueryTable={jumpToQuery} />}
        </div>
      </div>
    </div>
  );
}
