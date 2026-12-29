export interface StageInfo {
  index: number;
  op: string;
  summary: string;
}

export interface CompileResponse {
  ok: boolean;
  sql: string | null;
  formatted: string | null;
  ast_json: string | null;
  error: string | null;
  stage_count: number;
  base_summary: string;
  stages: StageInfo[];
  can_autofix: boolean;
  elapsed_ms: number;
}

export interface FormatResponse {
  ok: boolean;
  formatted: string | null;
  error: string | null;
}

export interface RewriteResponse {
  ok: boolean;
  rewritten: string | null;
  rewrite_count: number;
  error: string | null;
}

interface PipesqlWasmModule {
  default: () => Promise<unknown>;
  compile_pipe_sql: (
    input: string,
    source_dialect: string,
    target_dialect: string,
    pretty: boolean
  ) => string;
  format_pipe_sql: (input: string) => string;
  rewrite_pipe_sql: (input: string, source_dialect: string) => string;
}

let wasmMod: PipesqlWasmModule | null = null;
let initPromise: Promise<void> | null = null;
let initMs = 0;

export function getPipesqlInitMs(): number {
  return initMs;
}

export function isPipesqlReady(): boolean {
  return wasmMod !== null;
}

export async function initPipesql(): Promise<void> {
  if (wasmMod) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const t0 = performance.now();
    // Dynamically import from Worker public assets so Vite does not choke on the wasm-pack URL.
    const url = "/pipesql/pkg/pipesql_wasm.js";
    const mod = (await import(/* @vite-ignore */ url)) as PipesqlWasmModule;
    await mod.default();
    wasmMod = mod;
    initMs = performance.now() - t0;
  })();

  try {
    await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

export function compilePipeSql(
  input: string,
  sourceDialect: "databricks" | "googlesql",
  targetDialect: "datafusion" | "duckdb" | "ansi",
  pretty = true
): CompileResponse {
  if (!wasmMod) {
    return {
      ok: false,
      sql: null,
      formatted: null,
      ast_json: null,
      error: "pipesql-core WebAssembly module is still loading.",
      stage_count: 0,
      base_summary: "",
      stages: [],
      can_autofix: false,
      elapsed_ms: 0,
    };
  }
  const t0 = performance.now();
  const raw = wasmMod.compile_pipe_sql(input, sourceDialect, targetDialect, pretty);
  const elapsed_ms = performance.now() - t0;
  const parsed = JSON.parse(raw) as Omit<CompileResponse, "elapsed_ms">;
  return { ...parsed, elapsed_ms };
}

export function formatPipeSql(input: string): FormatResponse {
  if (!wasmMod) {
    return { ok: false, formatted: null, error: "WASM not initialized." };
  }
  return JSON.parse(wasmMod.format_pipe_sql(input)) as FormatResponse;
}

export function rewritePipeSql(
  input: string,
  sourceDialect: "databricks" | "googlesql" = "databricks"
): RewriteResponse {
  if (!wasmMod) {
    return { ok: false, rewritten: null, rewrite_count: 0, error: "WASM not initialized." };
  }
  return JSON.parse(wasmMod.rewrite_pipe_sql(input, sourceDialect)) as RewriteResponse;
}
