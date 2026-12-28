<p align="center">
  <a href="https://localhouse.dev">
    <img src="https://localhouse.dev/assets/hero.png" alt="localhouse.dev — LocalStack for the Modern Lakehouse" width="100%" />
  </a>
</p>

<p align="center">
  <strong>LocalStack for the Modern Lakehouse.</strong><br/>
  Cloudflare Worker, flagship suite hub, live <code>pipesql</code> Rust&rarr;WASM playground, and <code>get.localhouse.dev</code> SHA-256 installer for the offline-first Databricks, Delta Lake, and Iceberg Rust suite under <code>github.com/david-engelmann</code>.
</p>

<p align="center">
  <a href="https://github.com/david-engelmann/localhouse/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/david-engelmann/localhouse/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" /></a>
  <a href="https://localhouse.dev"><img src="https://img.shields.io/badge/Live%20Hub-localhouse.dev-f97316?style=flat-square" alt="Live Hub" /></a>
  <a href="https://pipesql.localhouse.dev"><img src="https://img.shields.io/badge/WASM%20Playground-pipesql.localhouse.dev-10b981?style=flat-square" alt="WASM Playground" /></a>
  <a href="https://github.com/david-engelmann/localhouse/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-3b82f6?style=flat-square" alt="License: MIT" /></a>
</p>

> Not affiliated with or endorsed by Databricks.

## Live Hostnames

| Hostname | Purpose |
|---|---|
| [`localhouse.dev`](https://localhouse.dev) | Flagship suite hub, install bar &amp; roadmap |
| [`www.localhouse.dev`](https://www.localhouse.dev) | Canonical `301` redirect to `https://localhouse.dev` |
| [`get.localhouse.dev`](https://get.localhouse.dev) | Checksum-verified POSIX installer (`curl -fsSL https://get.localhouse.dev \| sh`, `/zerobusd`, `/json`) |
| [`pipesql.localhouse.dev`](https://pipesql.localhouse.dev) | Live in-browser `pipesql-core` Rust&rarr;WASM playground |
| [`zerobus.localhouse.dev`](https://zerobus.localhouse.dev) | Edge-proxied `zerobus-local` product site &amp; interactive Console demo |
| [`opensharing.localhouse.dev`](https://opensharing.localhouse.dev) | Edge-proxied `opensharing-rs` site |
| [`icegauge.localhouse.dev`](https://icegauge.localhouse.dev) | Edge-proxied `icegauge` conformance matrix &amp; site |
| [`lakewatch.localhouse.dev`](https://lakewatch.localhouse.dev) | Edge-proxied `lakewatch-local` site |

## Quickstart

```bash
# Install all 5 prebuilt binaries with SHA-256 verification
curl -fsSL https://get.localhouse.dev | sh

# Or install a single tool
curl -fsSL https://get.localhouse.dev/zerobusd | sh

# Or install via cargo-binstall
cargo binstall zerobusd pipesql-cli opensharing-cli icegauge-cli lw-cli
```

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
