import { useEffect, useState } from "react";
import { TopNav } from "./components/TopNav";
import { HomePage } from "./pages/HomePage";
import { ZerobusPage } from "./pages/ZerobusPage";
import { SandboxPage } from "./pages/SandboxPage";
import { dataEngine, type DuckStatus } from "./engine/duckdbEngine";
import { initPipesql, isPipesqlReady } from "./engine/pipesqlWasm";
import { resolveInitialRoute, routeToPath, type AppRoute, type SandboxTab } from "./lib/routing";
import { useTheme } from "./lib/theme";

export function App() {
  const [theme, toggleTheme] = useTheme();
  const [route, setRoute] = useState<AppRoute>(() =>
    resolveInitialRoute(window.location.hostname, window.location.pathname)
  );
  const [pipesqlReady, setPipesqlReady] = useState(isPipesqlReady());
  const [duckStatus, setDuckStatus] = useState<DuckStatus>(dataEngine.getStatus());

  useEffect(() => {
    const titles: Record<string, string> = {
      home: "localhouse.dev — Local Infrastructure for the Modern Lakehouse",
      "zerobus-home": "Zerobus Local (zerobusd) — localhouse.dev",
      "sandbox/pipesql": "Pipe SQL + DuckDB Studio — localhouse.dev",
      "sandbox/zerobus": "Zerobus Ingest Sandbox — localhouse.dev",
      "sandbox/icegauge": "Icegauge Conformance Matrix — localhouse.dev",
      "sandbox/lakewatch": "Lakewatch Detection Studio — localhouse.dev",
      "sandbox/opensharing": "OpenSharing v2 Protocol Studio — localhouse.dev",
    };
    const key = route.page === "sandbox" ? `sandbox/${route.tab}` : route.page;
    document.title = titles[key] ?? titles.home;
  }, [route]);

  useEffect(() => {
    void initPipesql()
      .then(() => setPipesqlReady(true))
      .catch((err) => console.error("pipesql-wasm init failed:", err));

    const unsub = dataEngine.subscribe(() => {
      setDuckStatus(dataEngine.getStatus());
    });
    void dataEngine.init().then(setDuckStatus);

    const onPop = () => {
      setRoute(resolveInitialRoute(window.location.hostname, window.location.pathname));
    };
    window.addEventListener("popstate", onPop);
    return () => {
      unsub();
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  function navigate(next: AppRoute) {
    setRoute(next);
    const nextPath = routeToPath(next);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function handleSandboxTab(tab: SandboxTab) {
    navigate({ page: "sandbox", tab });
  }

  const engineLabel =
    duckStatus === "ready" && pipesqlReady
      ? "WASM + DuckDB Ready"
      : duckStatus === "fallback" && pipesqlReady
      ? "WASM Ready (Fallback DB)"
      : "Booting WASM Engine…";

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--ink)]">
      <TopNav
        route={route}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={navigate}
        engineLabel={engineLabel}
        engineState={duckStatus === "ready" ? "ready" : duckStatus === "fallback" ? "fallback" : "loading"}
      />

      <main className="flex-1 flex flex-col">
        {route.page === "home" && (
          <HomePage
            theme={theme}
            onNavigate={navigate}
            pipesqlReady={pipesqlReady}
            duckReady={duckStatus === "ready" || duckStatus === "fallback"}
          />
        )}
        {route.page === "zerobus-home" && (
          <ZerobusPage theme={theme} onNavigate={navigate} />
        )}
        {route.page === "sandbox" && (
          <SandboxPage
            activeTab={route.tab}
            onTabChange={handleSandboxTab}
            theme={theme}
            pipesqlReady={pipesqlReady}
            duckReady={duckStatus === "ready" || duckStatus === "fallback"}
          />
        )}
      </main>

      {route.page !== "sandbox" && (
        <footer className="border-t hairline bg-[var(--surface)]">
          <div className="mx-auto max-w-[1440px] px-5 lg:px-10 py-6 flex flex-wrap items-center justify-between gap-4 text-[12px] text-[var(--ink-muted)] font-mono-data">
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => navigate({ page: "home" })} className="hover:text-[var(--ink)] cursor-pointer">
                localhouse.dev
              </button>
              <button type="button" onClick={() => navigate({ page: "sandbox", tab: "pipesql" })} className="hover:text-[var(--ink)] cursor-pointer">
                pipesql
              </button>
              <button type="button" onClick={() => navigate({ page: "zerobus-home" })} className="hover:text-[var(--ink)] cursor-pointer">
                zerobus
              </button>
              <button type="button" onClick={() => navigate({ page: "sandbox", tab: "icegauge" })} className="hover:text-[var(--ink)] cursor-pointer">
                icegauge
              </button>
              <button type="button" onClick={() => navigate({ page: "sandbox", tab: "lakewatch" })} className="hover:text-[var(--ink)] cursor-pointer">
                lakewatch
              </button>
              <button type="button" onClick={() => navigate({ page: "sandbox", tab: "opensharing" })} className="hover:text-[var(--ink)] cursor-pointer">
                opensharing
              </button>
              <a href="https://get.localhouse.dev" target="_blank" rel="noreferrer" className="hover:text-[var(--ink)]">
                get.localhouse.dev
              </a>
            </div>
            <span>MIT License · David Engelmann · Not affiliated with or endorsed by Databricks.</span>
          </div>
        </footer>
      )}
    </div>
  );
}
