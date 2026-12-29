export interface ZerobusBenchRow {
  frontend: string;
  shortLabel: string;
  rows: number;
  elapsedSec: number;
  rowsPerSec: number;
  mibPerSec: number | null;
  p50Ms: number;
  p99Ms: number;
}

// Measured directly from `cargo run --release -p zerobus-frontends --example bench_ingest`
// (batch_size=500, 120,000 rows committed end-to-end via ACID delta-rs commits)
// Hardware: Apple M3 Max (16 logical CPUs, 128 GiB RAM, local APFS SSD)
export const ZEROBUS_HARDWARE =
  "Apple M3 Max · 16 logical CPUs · 128 GiB RAM · local APFS SSD · batch_size=500";

export const ZEROBUS_CONFORMANCE = {
  cassettes: 6,
  interactions: 16,
  strictDiffs: 0,
  protoVersion: "v3.3.0 (proto2)",
};

export const ZEROBUS_BENCHMARKS: ZerobusBenchRow[] = [
  {
    frontend: "gRPC EphemeralStream",
    shortLabel: "gRPC Stream",
    rows: 50000,
    elapsedSec: 6.43,
    rowsPerSec: 7771,
    mibPerSec: 1.09,
    p50Ms: 50.71,
    p99Ms: 285.68,
  },
  {
    frontend: "REST InsertRecords",
    shortLabel: "REST Insert",
    rows: 20000,
    elapsedSec: 3.28,
    rowsPerSec: 6100,
    mibPerSec: 0.87,
    p50Ms: 74.81,
    p99Ms: 213.37,
  },
  {
    frontend: "Arrow Flight DoPut",
    shortLabel: "Arrow Flight",
    rows: 50000,
    elapsedSec: 8.31,
    rowsPerSec: 6014,
    mibPerSec: null,
    p50Ms: 66.49,
    p99Ms: 248.46,
  },
];
