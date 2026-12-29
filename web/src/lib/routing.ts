export type SandboxTab =
  | "pipesql"
  | "zerobus"
  | "icegauge"
  | "lakewatch"
  | "opensharing";

export type AppRoute =
  | { page: "home" }
  | { page: "zerobus-home" }
  | { page: "sandbox"; tab: SandboxTab };

export function resolveInitialRoute(hostname: string, pathname: string): AppRoute {
  const host = hostname.toLowerCase();
  const path = pathname.toLowerCase().replace(/\/+$/, "") || "/";

  if (host === "pipesql.localhouse.dev") {
    return { page: "sandbox", tab: "pipesql" };
  }
  if (host === "zerobus.localhouse.dev") {
    if (path === "/demo.html" || path === "/demo" || path === "/sandbox") {
      return { page: "sandbox", tab: "zerobus" };
    }
    return { page: "zerobus-home" };
  }
  if (host === "icegauge.localhouse.dev") {
    return { page: "sandbox", tab: "icegauge" };
  }
  if (host === "lakewatch.localhouse.dev") {
    return { page: "sandbox", tab: "lakewatch" };
  }
  if (host === "opensharing.localhouse.dev") {
    return { page: "sandbox", tab: "opensharing" };
  }

  // Apex localhouse.dev or localhost dev
  if (path === "/sandbox" || path === "/sandbox/pipesql" || path === "/pipesql") {
    return { page: "sandbox", tab: "pipesql" };
  }
  if (path === "/sandbox/zerobus" || path === "/zerobus/demo" || path === "/demo.html") {
    return { page: "sandbox", tab: "zerobus" };
  }
  if (path === "/zerobus") {
    return { page: "zerobus-home" };
  }
  if (path === "/sandbox/icegauge" || path === "/icegauge") {
    return { page: "sandbox", tab: "icegauge" };
  }
  if (path === "/sandbox/lakewatch" || path === "/lakewatch") {
    return { page: "sandbox", tab: "lakewatch" };
  }
  if (path === "/sandbox/opensharing" || path === "/opensharing") {
    return { page: "sandbox", tab: "opensharing" };
  }
  return { page: "home" };
}

export function routeToPath(route: AppRoute): string {
  if (route.page === "home") return "/";
  if (route.page === "zerobus-home") return "/zerobus";
  return `/sandbox/${route.tab}`;
}

export const SUITE_TOOLS = [
  {
    id: "zerobus" as const,
    stage: "01",
    category: "Ingest",
    name: "zerobus-local",
    binary: "zerobusd",
    crate: "zerobusd",
    version: "v0.2.1",
    url: "https://zerobus.localhouse.dev",
    demoUrl: "https://zerobus.localhouse.dev/demo.html",
    repo: "https://github.com/david-engelmann/zerobus-local",
    summary:
      "Wire-compatible Databricks Zerobus Ingest v3.3.0 daemon (gRPC, PersistentStream, Avro, Arrow Flight, REST, OAuth/UC RBAC) committing ACID Delta tables.",
    proof: "6 live VCR cassettes · 0 strict diffs",
    install: "curl -fsSL https://get.localhouse.dev/zerobusd | sh",
  },
  {
    id: "pipesql" as const,
    stage: "02",
    category: "Query",
    name: "pipesql-rs",
    binary: "pipesql",
    crate: "pipesql-cli",
    version: "v0.2.2",
    url: "https://pipesql.localhouse.dev",
    demoUrl: "https://pipesql.localhouse.dev",
    repo: "https://github.com/david-engelmann/pipesql-rs",
    summary:
      "Native Rust compiler, AST rewriter, dialect validator, formatter, LSP, and DataFusion runner for Databricks SQL & GoogleSQL Pipe Syntax (|>).",
    proof: "122/122 live Databricks SQL parity",
    install: "curl -fsSL https://get.localhouse.dev/pipesql | sh",
  },
  {
    id: "opensharing" as const,
    stage: "03",
    category: "Share",
    name: "opensharing-rs",
    binary: "opensharing",
    crate: "opensharing-cli",
    version: "v0.4.0",
    url: "https://opensharing.localhouse.dev",
    demoUrl: "https://opensharing.localhouse.dev",
    repo: "https://github.com/david-engelmann/opensharing-rs",
    summary:
      "Zero-copy OpenSharing v2 & Delta Sharing server, async Arrow client, and CLI with Deletion Vectors, Column Mapping, CDF, and governed AgentSkills.",
    proof: "Arrow 60 · 6 object_store backends",
    install: "curl -fsSL https://get.localhouse.dev/opensharing | sh",
  },
  {
    id: "icegauge" as const,
    stage: "04",
    category: "Verify",
    name: "icegauge",
    binary: "icegauge",
    crate: "icegauge-cli",
    version: "v0.2.2",
    url: "https://icegauge.localhouse.dev",
    demoUrl: "https://icegauge.localhouse.dev",
    repo: "https://github.com/david-engelmann/icegauge",
    summary:
      "Multi-engine Apache Iceberg REST conformance suite, regression diff engine, and token-scrubbing VCR replay proxy across 4 query engines.",
    proof: "86 scrubbed cassettes · 4 engines",
    install: "curl -fsSL https://get.localhouse.dev/icegauge | sh",
  },
  {
    id: "lakewatch" as const,
    stage: "05",
    category: "Secure",
    name: "lakewatch-local",
    binary: "lakewatch-local",
    crate: "lw-cli",
    version: "v0.2.2",
    url: "https://lakewatch.localhouse.dev",
    demoUrl: "https://lakewatch.localhouse.dev",
    repo: "https://github.com/david-engelmann/lakewatch-local",
    summary:
      "Offline Detection-as-Code runtime, parser validator, Sigma-to-Pipe compiler, SARIF reporter, and MITRE ATT&CK/ATLAS coverage analyzer.",
    proof: "153/153 parser parity · 1.05ms p50",
    install: "curl -fsSL https://get.localhouse.dev/lakewatch | sh",
  },
];
