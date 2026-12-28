# localhouse.dev

**LocalStack for the Modern Lakehouse** — Cloudflare Worker, flagship hub, live `pipesql` Rust→WASM playground, and `get.localhouse.dev` SHA-256 installer for the offline-first Databricks/Delta/Iceberg Rust suite under `github.com/david-engelmann`.

> Not affiliated with or endorsed by Databricks.

## Live Hostnames

| Hostname | Purpose |
|---|---|
| [`localhouse.dev`](https://localhouse.dev) | Flagship suite hub, install bar & roadmap |
| [`get.localhouse.dev`](https://get.localhouse.dev) | Checksum-verified POSIX installer (`curl -fsSL https://get.localhouse.dev \| sh`) |
| [`pipesql.localhouse.dev`](https://pipesql.localhouse.dev) | Live in-browser `pipesql-core` Rust→WASM playground |
| [`zerobus.localhouse.dev`](https://zerobus.localhouse.dev) | Edge-proxied `zerobus-local` product site & interactive Console demo |
| [`opensharing.localhouse.dev`](https://opensharing.localhouse.dev) | Edge-proxied `opensharing-rs` site |
| [`icegauge.localhouse.dev`](https://icegauge.localhouse.dev) | Edge-proxied `icegauge` conformance matrix & site |
| [`lakewatch.localhouse.dev`](https://lakewatch.localhouse.dev) | Edge-proxied `lakewatch-local` site |

## Development

```bash
export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
npm install
npm run typecheck
npm test
npm run deploy:dry-run
```

Rebuild the `pipesql-core` WebAssembly bundle after bumping `wasm/pipesql-wasm/Cargo.toml`:

```bash
export PATH="$HOME/.cargo/bin:$PATH"
npm run build:wasm
```

## License

MIT — see [LICENSE](LICENSE).
