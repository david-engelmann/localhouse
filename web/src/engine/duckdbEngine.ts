import * as duckdb from "@duckdb/duckdb-wasm";
import icegaugeR2 from "../data/icegauge-r2.json";
import icegaugeS3 from "../data/icegauge-s3.json";

export interface QueryColumn {
  name: string;
  type: string;
}

export interface QueryResult {
  columns: QueryColumn[];
  rows: Record<string, unknown>[];
  rowCount: number;
  elapsedMs: number;
  engine: "duckdb-wasm" | "in-memory-fallback";
}

export interface DeltaCommitEntry {
  version: number;
  timestamp: string;
  operation: "WRITE" | "OPTIMIZE" | "CREATE TABLE";
  format: "JSON gRPC" | "Avro PersistentStream" | "Arrow Flight" | "COMPACT";
  fileName: string;
  rowsAdded: number;
  bytes: number;
  p50Ms: number;
}

export interface TableMeta {
  name: string;
  fullName: string;
  rowCount: number;
  deltaVersion: number;
  files: number;
  description: string;
  columns: { name: string; type: string; nullable: boolean }[];
}

export type DuckStatus = "idle" | "loading" | "ready" | "fallback";

const AGENTS = [
  { id: "sql-planner", tool: "delta_scan", baseLatency: 11, tokens: 420 },
  { id: "fraud-scorer", tool: "grpc_stream", baseLatency: 18, tokens: 610 },
  { id: "rag-retriever", tool: "vector_search", baseLatency: 34, tokens: 1290 },
  { id: "policy-guard", tool: "uc_rbac_check", baseLatency: 6, tokens: 185 },
  { id: "embed-worker", tool: "avro_decode", baseLatency: 22, tokens: 840 },
  { id: "order-router", tool: "policy_check", baseLatency: 9, tokens: 295 },
];
const REGIONS = ["us-west-2", "us-east-1", "eu-central-1", "ap-southeast-1"];
const CHANNELS = ["enterprise", "self-serve", "api-partner", "marketplace"];
const TIERS = ["scale", "growth", "starter"];

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function sqlEscape(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  if (typeof val === "boolean") return val ? "TRUE" : "FALSE";
  return `'${String(val).replace(/'/g, "''")}'`;
}

function buildSeedTelemetry(count: number, startSeq = 1000, seed = 42, minutesAgoStart = 360) {
  const rand = seeded(seed);
  const now = Date.parse("2026-12-29T17:20:00Z");
  const rows: {
    event_id: string;
    agent_id: string;
    tool_name: string;
    region: string;
    latency_ms: number;
    tokens_used: number;
    verdict: string;
    event_time: string;
  }[] = [];

  for (let i = 0; i < count; i++) {
    const ag = AGENTS[Math.floor(rand() * AGENTS.length)];
    const region = REGIONS[Math.floor(rand() * REGIONS.length)];
    const jitter = Math.pow(rand(), 1.8) * 32;
    const latency = Math.max(2, Math.round(ag.baseLatency + jitter));
    const tokens = Math.max(40, Math.round(ag.tokens * (0.6 + rand() * 0.9)));
    const r = rand();
    const verdict = r < 0.84 ? "PASS" : r < 0.94 ? "ALLOW" : r < 0.985 ? "ASK" : "DENY";
    const ts = new Date(now - (minutesAgoStart - (i / count) * minutesAgoStart) * 60000);
    rows.push({
      event_id: `evt_${startSeq + i}`,
      agent_id: ag.id,
      tool_name: ag.tool,
      region,
      latency_ms: latency,
      tokens_used: tokens,
      verdict,
      event_time: ts.toISOString(),
    });
  }
  return rows;
}

function buildSeedOrders(count = 180) {
  const rand = seeded(1337);
  const now = Date.parse("2026-12-29T17:20:00Z");
  const rows = [];
  for (let i = 0; i < count; i++) {
    const region = REGIONS[Math.floor(rand() * REGIONS.length)];
    const channel = CHANNELS[Math.floor(rand() * CHANNELS.length)];
    const tier = TIERS[Math.floor(rand() * TIERS.length)];
    const baseAmt = tier === "scale" ? 1850 : tier === "growth" ? 490 : 120;
    const amount = Math.round(baseAmt * (0.55 + rand() * 1.45) * 100) / 100;
    const margin = Math.round((58 + rand() * 28) * 10) / 10;
    const r = rand();
    const status = r < 0.82 ? "CAPTURED" : r < 0.93 ? "AUTHORIZED" : "REFUNDED";
    const ts = new Date(now - Math.floor(rand() * 14 * 24 * 60) * 60000);
    rows.push({
      order_id: `ord_${5000 + i}`,
      region,
      channel,
      tier,
      amount_usd: amount,
      margin_pct: margin,
      status,
      created_at: ts.toISOString(),
    });
  }
  return rows;
}

function buildSeedTraces(count = 160) {
  const rand = seeded(2026);
  const now = Date.parse("2026-12-29T17:20:00Z");
  const principals = [
    "sp-agent-ingest",
    "sp-rag-prod",
    "sp-etl-nightly",
    "svc-support-bot",
    "user-alice",
    "sp-untrusted-ext",
  ];
  const badIps = ["198.51.100.44", "203.0.113.91", "192.0.2.77"];
  const corpIps = ["10.42.8.11", "10.42.8.19", "10.42.14.3", "10.42.20.88"];
  const tools = [
    "unity_catalog.read",
    "system.secrets.export",
    "shell.exec",
    "vector.query",
    "prompt.system_dump",
    "egress.http_post",
    "delta.write",
  ];
  const rows = [];
  for (let i = 0; i < count; i++) {
    const isSuspicious = i % 11 === 0 || i % 17 === 0;
    const principal = isSuspicious
      ? principals[i % 2 === 0 ? 5 : 3]
      : principals[Math.floor(rand() * 5)];
    const source_ip = isSuspicious
      ? badIps[i % badIps.length]
      : corpIps[Math.floor(rand() * corpIps.length)];
    const tool_name = isSuspicious
      ? ["system.secrets.export", "prompt.system_dump", "egress.http_post", "shell.exec"][i % 4]
      : tools[Math.floor(rand() * tools.length)];
    const decision = isSuspicious ? (i % 3 === 0 ? "DENY" : "ASK") : rand() < 0.92 ? "ALLOW" : "ASK";
    const risk_score = isSuspicious
      ? Math.round(76 + rand() * 23)
      : Math.round(8 + rand() * 44);
    const payload_bytes = isSuspicious
      ? Math.round(180000 + rand() * 900000)
      : Math.round(1200 + rand() * 42000);
    const ts = new Date(now - Math.floor(rand() * 180) * 60000);
    rows.push({
      trace_id: `tr_${9000 + i}`,
      principal,
      source_ip,
      tool_name,
      action: tool_name.split(".")[1] || "invoke",
      decision,
      risk_score,
      payload_bytes,
      event_time: ts.toISOString(),
    });
  }
  return rows;
}

interface RawIcegaugeOutcome {
  engine: string;
  engine_version: string;
  suite: string;
  check_id: string;
  status: string;
  http_status?: number | null;
  p50_ms?: number | null;
  p95_ms?: number | null;
}

function buildIcegaugeOutcomes() {
  const mapRows = (outcomes: RawIcegaugeOutcome[], backend: string) =>
    outcomes.map((o) => ({
      catalog_backend: backend,
      engine: o.engine,
      engine_version: o.engine_version,
      suite: o.suite,
      check_id: o.check_id,
      status: o.status,
      http_status: o.http_status ?? 0,
      p50_ms: Number((o.p50_ms ?? 0).toFixed(2)),
      p95_ms: Number((o.p95_ms ?? 0).toFixed(2)),
    }));
  return [
    ...mapRows(icegaugeR2.outcomes as RawIcegaugeOutcome[], "Cloudflare R2"),
    ...mapRows(icegaugeS3.outcomes as RawIcegaugeOutcome[], "Workspace S3"),
  ];
}

class LocalhouseDataEngine {
  private db: duckdb.AsyncDuckDB | null = null;
  private conn: duckdb.AsyncDuckDBConnection | null = null;
  private status: DuckStatus = "idle";
  private initMs = 0;
  private initPromise: Promise<DuckStatus> | null = null;
  private listeners = new Set<() => void>();

  private seqCounter = 1240;
  private deltaVersion = 3;
  private fileCount = 3;
  private schemaRejections = 0;
  private rbacDenials = 0;
  private commits: DeltaCommitEntry[] = [
    {
      version: 0,
      timestamp: "2026-12-29T16:40:00.000Z",
      operation: "CREATE TABLE",
      format: "JSON gRPC",
      fileName: "_delta_log/00000000000000000000.json",
      rowsAdded: 0,
      bytes: 812,
      p50Ms: 4.2,
    },
    {
      version: 1,
      timestamp: "2026-12-29T16:52:11.000Z",
      operation: "WRITE",
      format: "JSON gRPC",
      fileName: "part-00001-a91f.snappy.parquet",
      rowsAdded: 120,
      bytes: 18420,
      p50Ms: 48.6,
    },
    {
      version: 2,
      timestamp: "2026-12-29T17:06:34.000Z",
      operation: "WRITE",
      format: "Avro PersistentStream",
      fileName: "part-00002-7c0b.snappy.parquet",
      rowsAdded: 80,
      bytes: 12910,
      p50Ms: 52.1,
    },
    {
      version: 3,
      timestamp: "2026-12-29T17:19:48.000Z",
      operation: "WRITE",
      format: "Arrow Flight",
      fileName: "part-00003-e204.snappy.parquet",
      rowsAdded: 40,
      bytes: 7340,
      p50Ms: 61.4,
    },
  ];

  // Fallback in-memory data if DuckDB-WASM CDN is unreachable
  private memTelemetry = buildSeedTelemetry(240, 1000, 42, 360);
  private memOrders = buildSeedOrders(180);
  private memTraces = buildSeedTraces(160);
  private memIcegauge = buildIcegaugeOutcomes();

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  getStatus(): DuckStatus {
    return this.status;
  }

  getInitMs(): number {
    return this.initMs;
  }

  getTelemetryStats() {
    return {
      deltaVersion: this.deltaVersion,
      fileCount: this.fileCount,
      commits: [...this.commits].reverse(),
      schemaRejections: this.schemaRejections,
      rbacDenials: this.rbacDenials,
      totalRows: this.memTelemetry.length,
    };
  }

  recordFault(kind: "schema" | "rbac") {
    if (kind === "schema") this.schemaRejections += 1;
    else this.rbacDenials += 1;
    this.emit();
  }

  compactDelta() {
    this.deltaVersion += 1;
    this.fileCount = 1;
    this.commits.push({
      version: this.deltaVersion,
      timestamp: new Date().toISOString(),
      operation: "OPTIMIZE",
      format: "COMPACT",
      fileName: `part-00000-compact-v${this.deltaVersion}.zstd.parquet`,
      rowsAdded: 0,
      bytes: this.memTelemetry.length * 142,
      p50Ms: 28.4,
    });
    this.emit();
  }

  async init(): Promise<DuckStatus> {
    if (this.status === "ready" || this.status === "fallback") return this.status;
    if (this.initPromise) return this.initPromise;

    this.status = "loading";
    this.emit();

    this.initPromise = (async () => {
      const t0 = performance.now();
      try {
        const bundles = duckdb.getJsDelivrBundles();
        const bundle = await duckdb.selectBundle(bundles);
        const workerUrl = URL.createObjectURL(
          new Blob([`importScripts("${bundle.mainWorker}");`], {
            type: "text/javascript",
          })
        );
        const worker = new Worker(workerUrl);
        const logger = new duckdb.VoidLogger();
        const db = new duckdb.AsyncDuckDB(logger, worker);
        await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
        URL.revokeObjectURL(workerUrl);

        const conn = await db.connect();
        await this.seedDuckDb(conn);

        this.db = db;
        this.conn = conn;
        this.initMs = performance.now() - t0;
        this.status = "ready";
        this.emit();
        return this.status;
      } catch (err) {
        console.warn("DuckDB-WASM unavailable, using in-memory fallback:", err);
        this.initMs = performance.now() - t0;
        this.status = "fallback";
        this.emit();
        return this.status;
      }
    })();

    return this.initPromise;
  }

  private async seedDuckDb(conn: duckdb.AsyncDuckDBConnection) {
    await conn.query(`
      CREATE TABLE telemetry_events (
        event_id VARCHAR,
        agent_id VARCHAR,
        tool_name VARCHAR,
        region VARCHAR,
        latency_ms INTEGER,
        tokens_used INTEGER,
        verdict VARCHAR,
        event_time TIMESTAMP
      );
    `);
    await this.insertTelemetryRows(conn, this.memTelemetry);

    await conn.query(`
      CREATE TABLE commerce_orders (
        order_id VARCHAR,
        region VARCHAR,
        channel VARCHAR,
        tier VARCHAR,
        amount_usd DOUBLE,
        margin_pct DOUBLE,
        status VARCHAR,
        created_at TIMESTAMP
      );
    `);
    const orderValues = this.memOrders
      .map(
        (r) =>
          `(${sqlEscape(r.order_id)},${sqlEscape(r.region)},${sqlEscape(r.channel)},${sqlEscape(r.tier)},${r.amount_usd},${r.margin_pct},${sqlEscape(r.status)},CAST(${sqlEscape(r.created_at)} AS TIMESTAMP))`
      )
      .join(",");
    await conn.query(`INSERT INTO commerce_orders VALUES ${orderValues};`);

    await conn.query(`
      CREATE TABLE gateway_traces (
        trace_id VARCHAR,
        principal VARCHAR,
        source_ip VARCHAR,
        tool_name VARCHAR,
        action VARCHAR,
        decision VARCHAR,
        risk_score INTEGER,
        payload_bytes INTEGER,
        event_time TIMESTAMP
      );
    `);
    const traceValues = this.memTraces
      .map(
        (r) =>
          `(${sqlEscape(r.trace_id)},${sqlEscape(r.principal)},${sqlEscape(r.source_ip)},${sqlEscape(r.tool_name)},${sqlEscape(r.action)},${sqlEscape(r.decision)},${r.risk_score},${r.payload_bytes},CAST(${sqlEscape(r.event_time)} AS TIMESTAMP))`
      )
      .join(",");
    await conn.query(`INSERT INTO gateway_traces VALUES ${traceValues};`);

    await conn.query(`
      CREATE TABLE icegauge_outcomes (
        catalog_backend VARCHAR,
        engine VARCHAR,
        engine_version VARCHAR,
        suite VARCHAR,
        check_id VARCHAR,
        status VARCHAR,
        http_status INTEGER,
        p50_ms DOUBLE,
        p95_ms DOUBLE
      );
    `);
    const iceValues = this.memIcegauge
      .map(
        (r) =>
          `(${sqlEscape(r.catalog_backend)},${sqlEscape(r.engine)},${sqlEscape(r.engine_version)},${sqlEscape(r.suite)},${sqlEscape(r.check_id)},${sqlEscape(r.status)},${r.http_status},${r.p50_ms},${r.p95_ms})`
      )
      .join(",");
    await conn.query(`INSERT INTO icegauge_outcomes VALUES ${iceValues};`);
  }

  private async insertTelemetryRows(
    conn: duckdb.AsyncDuckDBConnection,
    rows: typeof this.memTelemetry
  ) {
    const chunkSize = 120;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const slice = rows.slice(i, i + chunkSize);
      const vals = slice
        .map(
          (r) =>
            `(${sqlEscape(r.event_id)},${sqlEscape(r.agent_id)},${sqlEscape(r.tool_name)},${sqlEscape(r.region)},${r.latency_ms},${r.tokens_used},${sqlEscape(r.verdict)},CAST(${sqlEscape(r.event_time)} AS TIMESTAMP))`
        )
        .join(",");
      await conn.query(`INSERT INTO telemetry_events VALUES ${vals};`);
    }
  }

  async ingestZerobusBatch(
    count: number,
    format: "JSON gRPC" | "Avro PersistentStream" | "Arrow Flight"
  ): Promise<DeltaCommitEntry> {
    const t0 = performance.now();
    const newRows = buildSeedTelemetry(count, this.seqCounter, Date.now() & 0xffff, 45);
    this.seqCounter += count;
    this.memTelemetry.push(...newRows);

    if (this.conn) {
      await this.insertTelemetryRows(this.conn, newRows);
    }

    const elapsed = Math.max(8.2, performance.now() - t0);
    this.deltaVersion += 1;
    this.fileCount += 1;
    const entry: DeltaCommitEntry = {
      version: this.deltaVersion,
      timestamp: new Date().toISOString(),
      operation: "WRITE",
      format,
      fileName: `part-${String(this.fileCount).padStart(5, "0")}-${Math.random()
        .toString(16)
        .slice(2, 6)}.snappy.parquet`,
      rowsAdded: count,
      bytes: count * 168 + 1024,
      p50Ms: Number(elapsed.toFixed(1)),
    };
    this.commits.push(entry);
    this.emit();
    return entry;
  }

  async runSql(sql: string): Promise<QueryResult> {
    const t0 = performance.now();
    if (this.conn) {
      const table = await this.conn.query(sql);
      const elapsedMs = performance.now() - t0;
      const columns: QueryColumn[] = table.schema.fields.map((f) => ({
        name: f.name,
        type: String(f.type),
      }));
      const rawRows = table.toArray();
      const rows: Record<string, unknown>[] = rawRows.map((row) => {
        const obj: Record<string, unknown> = {};
        for (const col of columns) {
          const v = (row as Record<string, unknown>)[col.name];
          if (typeof v === "bigint") {
            obj[col.name] = Number(v);
          } else if (v instanceof Date) {
            obj[col.name] = v.toISOString();
          } else if (
            v &&
            typeof v === "object" &&
            "toNumber" in v &&
            typeof (v as { toNumber: () => number }).toNumber === "function"
          ) {
            obj[col.name] = (v as { toNumber: () => number }).toNumber();
          } else {
            obj[col.name] = v;
          }
        }
        return obj;
      });
      return {
        columns,
        rows,
        rowCount: rows.length,
        elapsedMs,
        engine: "duckdb-wasm",
      };
    }

    // Minimal deterministic fallback when DuckDB-WASM CDN is unavailable
    const elapsedMs = performance.now() - t0;
    const lower = sql.toLowerCase();
    if (lower.includes("icegauge_outcomes")) {
      const slice = this.memIcegauge.slice(0, 40);
      return {
        columns: Object.keys(slice[0]).map((name) => ({ name, type: "VARCHAR" })),
        rows: slice,
        rowCount: slice.length,
        elapsedMs,
        engine: "in-memory-fallback",
      };
    }
    if (lower.includes("gateway_traces")) {
      const slice = this.memTraces.slice(0, 40);
      return {
        columns: Object.keys(slice[0]).map((name) => ({ name, type: "VARCHAR" })),
        rows: slice,
        rowCount: slice.length,
        elapsedMs,
        engine: "in-memory-fallback",
      };
    }
    if (lower.includes("commerce_orders")) {
      const slice = this.memOrders.slice(0, 40);
      return {
        columns: Object.keys(slice[0]).map((name) => ({ name, type: "VARCHAR" })),
        rows: slice,
        rowCount: slice.length,
        elapsedMs,
        engine: "in-memory-fallback",
      };
    }

    // Aggregate telemetry_events cleanly for the hero chart fallback
    const grouped = new Map<string, { n: number; latSum: number; tokSum: number }>();
    for (const r of this.memTelemetry) {
      const g = grouped.get(r.agent_id) ?? { n: 0, latSum: 0, tokSum: 0 };
      g.n += 1;
      g.latSum += r.latency_ms;
      g.tokSum += r.tokens_used;
      grouped.set(r.agent_id, g);
    }
    const rows = [...grouped.entries()]
      .map(([agent_id, g]) => ({
        agent_id,
        events: g.n,
        avg_latency_ms: Math.round((g.latSum / g.n) * 10) / 10,
        total_tokens: g.tokSum,
      }))
      .sort((a, b) => b.events - a.events);

    return {
      columns: [
        { name: "agent_id", type: "VARCHAR" },
        { name: "events", type: "BIGINT" },
        { name: "avg_latency_ms", type: "DOUBLE" },
        { name: "total_tokens", type: "BIGINT" },
      ],
      rows,
      rowCount: rows.length,
      elapsedMs,
      engine: "in-memory-fallback",
    };
  }

  getTableCatalog(): TableMeta[] {
    return [
      {
        name: "telemetry_events",
        fullName: "main.telemetry.events",
        rowCount: this.memTelemetry.length,
        deltaVersion: this.deltaVersion,
        files: this.fileCount,
        description: "Live Zerobus-ingested agent telemetry & latency events (mutable via sandbox).",
        columns: [
          { name: "event_id", type: "STRING", nullable: false },
          { name: "agent_id", type: "STRING", nullable: false },
          { name: "tool_name", type: "STRING", nullable: false },
          { name: "region", type: "STRING", nullable: false },
          { name: "latency_ms", type: "INT", nullable: false },
          { name: "tokens_used", type: "INT", nullable: false },
          { name: "verdict", type: "STRING", nullable: false },
          { name: "event_time", type: "TIMESTAMP", nullable: false },
        ],
      },
      {
        name: "icegauge_outcomes",
        fullName: "main.conformance.icegauge_outcomes",
        rowCount: this.memIcegauge.length,
        deltaVersion: 1,
        files: 2,
        description: "Real 2026-12-13 Databricks Unity Catalog Iceberg REST measurements (R2 & S3).",
        columns: [
          { name: "catalog_backend", type: "STRING", nullable: false },
          { name: "engine", type: "STRING", nullable: false },
          { name: "engine_version", type: "STRING", nullable: false },
          { name: "suite", type: "STRING", nullable: false },
          { name: "check_id", type: "STRING", nullable: false },
          { name: "status", type: "STRING", nullable: false },
          { name: "http_status", type: "INT", nullable: false },
          { name: "p50_ms", type: "DOUBLE", nullable: false },
          { name: "p95_ms", type: "DOUBLE", nullable: false },
        ],
      },
      {
        name: "gateway_traces",
        fullName: "main.security.gateway_traces",
        rowCount: this.memTraces.length,
        deltaVersion: 1,
        files: 1,
        description: "Unity Gateway traces seeded with triggers for Lakewatch detection rules.",
        columns: [
          { name: "trace_id", type: "STRING", nullable: false },
          { name: "principal", type: "STRING", nullable: false },
          { name: "source_ip", type: "STRING", nullable: false },
          { name: "tool_name", type: "STRING", nullable: false },
          { name: "action", type: "STRING", nullable: false },
          { name: "decision", type: "STRING", nullable: false },
          { name: "risk_score", type: "INT", nullable: false },
          { name: "payload_bytes", type: "INT", nullable: false },
          { name: "event_time", type: "TIMESTAMP", nullable: false },
        ],
      },
      {
        name: "commerce_orders",
        fullName: "main.commerce.orders",
        rowCount: this.memOrders.length,
        deltaVersion: 1,
        files: 1,
        description: "Multi-region order ledger for aggregation, window, and margin analytics.",
        columns: [
          { name: "order_id", type: "STRING", nullable: false },
          { name: "region", type: "STRING", nullable: false },
          { name: "channel", type: "STRING", nullable: false },
          { name: "tier", type: "STRING", nullable: false },
          { name: "amount_usd", type: "DOUBLE", nullable: false },
          { name: "margin_pct", type: "DOUBLE", nullable: false },
          { name: "status", type: "STRING", nullable: false },
          { name: "created_at", type: "TIMESTAMP", nullable: false },
        ],
      },
    ];
  }

  getSampleTraces() {
    return this.memTraces;
  }

  dispose() {
    void this.conn?.close();
    void this.db?.terminate();
  }
}

export const dataEngine = new LocalhouseDataEngine();
