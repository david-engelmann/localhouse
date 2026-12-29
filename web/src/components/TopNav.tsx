import { Moon, Sun, ArrowUpRight } from "lucide-react";

function GitHubIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.29 1.18-3.1-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.81 1.18 1.84 1.18 3.1 0 4.41-2.7 5.39-5.26 5.67.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}
import type { AppRoute, SandboxTab } from "../lib/routing";
import type { ThemeMode } from "../lib/theme";

interface TopNavProps {
  route: AppRoute;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
  engineLabel?: string;
  engineState?: "loading" | "ready" | "fallback";
}

function BrandMark() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="2" y="3" width="20" height="5" stroke="currentColor" strokeWidth="1.75" />
      <rect x="2" y="10" width="13" height="5" stroke="currentColor" strokeWidth="1.75" />
      <rect x="17" y="10" width="5" height="5" fill="var(--accent)" />
      <rect x="2" y="17" width="20" height="4" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

const NAV_ITEMS: { label: string; route: AppRoute; matchTab?: SandboxTab }[] = [
  { label: "Overview", route: { page: "home" } },
  { label: "Pipe SQL", route: { page: "sandbox", tab: "pipesql" }, matchTab: "pipesql" },
  { label: "Zerobus", route: { page: "zerobus-home" }, matchTab: "zerobus" },
  { label: "Icegauge", route: { page: "sandbox", tab: "icegauge" }, matchTab: "icegauge" },
  { label: "Lakewatch", route: { page: "sandbox", tab: "lakewatch" }, matchTab: "lakewatch" },
  { label: "OpenSharing", route: { page: "sandbox", tab: "opensharing" }, matchTab: "opensharing" },
];

export function TopNav({
  route,
  theme,
  onToggleTheme,
  onNavigate,
  engineLabel,
  engineState,
}: TopNavProps) {
  const isActive = (item: (typeof NAV_ITEMS)[number]) => {
    if (item.route.page === "home") return route.page === "home";
    if (item.matchTab === "zerobus") {
      return route.page === "zerobus-home" || (route.page === "sandbox" && route.tab === "zerobus");
    }
    return route.page === "sandbox" && route.tab === item.matchTab;
  };

  return (
    <header
      className="sticky top-0 z-40 border-b hairline backdrop-blur-md"
      style={{
        backgroundColor: "color-mix(in srgb, var(--bg) 90%, transparent)",
      }}
    >
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-5 lg:px-8">
        <div className="flex items-center gap-6 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate({ page: "home" })}
            className="flex items-center gap-2.5 text-[var(--ink)] hover:opacity-80 transition-opacity cursor-pointer shrink-0"
          >
            <BrandMark />
            <span className="font-mono-data text-[13px] font-semibold tracking-tight">
              localhouse<span className="text-[var(--accent)]">.dev</span>
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-1" aria-label="Suite navigation">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item);
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  className={`relative px-2.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                    active
                      ? "text-[var(--ink)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      className="absolute inset-x-2.5 -bottom-[15px] h-[2px]"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {engineLabel && (
            <div className="hidden lg:flex items-center gap-2 border hairline px-2.5 py-1 text-[11px] font-mono-data text-[var(--ink-secondary)] bg-[var(--surface)]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${engineState === "loading" ? "status-pulse" : ""}`}
                style={{
                  backgroundColor:
                    engineState === "ready"
                      ? "var(--teal)"
                      : engineState === "loading"
                      ? "var(--amber)"
                      : "var(--cobalt)",
                }}
              />
              <span>{engineLabel}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            title={`Switch to ${theme === "light" ? "Dark Instrument" : "Paper"} theme`}
            aria-label="Toggle color theme"
            className="flex h-8 w-8 items-center justify-center border hairline bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors cursor-pointer"
          >
            {theme === "light" ? <Moon size={14} /> : <Sun size={14} />}
          </button>

          <a
            href="https://github.com/david-engelmann/localhouse"
            target="_blank"
            rel="noreferrer"
            className="hidden sm:flex h-8 items-center gap-1.5 border hairline bg-[var(--surface)] px-2.5 text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors"
          >
            <GitHubIcon size={13} />
            <span>GitHub</span>
          </a>

          <button
            type="button"
            onClick={() => onNavigate({ page: "sandbox", tab: "pipesql" })}
            className="flex h-8 items-center gap-1.5 px-3 text-[12px] font-semibold transition-opacity hover:opacity-90 cursor-pointer"
            style={{
              backgroundColor: "var(--btn-ink-bg)",
              color: "var(--btn-ink-fg)",
            }}
          >
            <span>Web Sandbox</span>
            <ArrowUpRight size={13} />
          </button>
        </div>
      </div>
    </header>
  );
}
