export interface ToolSpec {
  id: string;
  alias: string;
  binary: string;
  repo: string;
  crate: string;
  checksumMode: "per-file" | "sums-txt";
  assetPrefix: string;
  version: string;
  tagline: string;
  url: string;
}

export const TOOLS: ToolSpec[] = [
  {
    id: "zerobusd",
    alias: "zerobus",
    binary: "zerobusd",
    repo: "david-engelmann/zerobus-local",
    crate: "zerobusd",
    checksumMode: "per-file",
    assetPrefix: "zerobusd",
    version: "v0.2.1",
    tagline: "Wire-compatible Databricks Zerobus Ingest v3.3.0 daemon -> ACID Delta Lake",
    url: "https://zerobus.localhouse.dev",
  },
  {
    id: "pipesql",
    alias: "pipesql-cli",
    binary: "pipesql",
    repo: "david-engelmann/pipesql-rs",
    crate: "pipesql-cli",
    checksumMode: "per-file",
    assetPrefix: "pipesql",
    version: "v0.2.2",
    tagline: "Databricks SQL & GoogleSQL Pipe Syntax (|>) compiler, formatter & runner",
    url: "https://pipesql.localhouse.dev",
  },
  {
    id: "opensharing",
    alias: "opensharing-cli",
    binary: "opensharing",
    repo: "david-engelmann/opensharing-rs",
    crate: "opensharing-cli",
    checksumMode: "per-file",
    assetPrefix: "opensharing",
    version: "v0.4.0",
    tagline: "OpenSharing v2 & Delta Sharing server, async client & CLI in Rust",
    url: "https://opensharing.localhouse.dev",
  },
  {
    id: "icegauge",
    alias: "icegauge-cli",
    binary: "icegauge",
    repo: "david-engelmann/icegauge",
    crate: "icegauge-cli",
    checksumMode: "per-file",
    assetPrefix: "icegauge",
    version: "v0.2.2",
    tagline: "Multi-engine Apache Iceberg REST conformance suite & VCR replay proxy",
    url: "https://icegauge.localhouse.dev",
  },
  {
    id: "lakewatch",
    alias: "lakewatch-local",
    binary: "lakewatch-local",
    repo: "david-engelmann/lakewatch-local",
    crate: "lw-cli",
    checksumMode: "sums-txt",
    assetPrefix: "lakewatch-local",
    version: "v0.2.2",
    tagline: "Offline Detection-as-Code runtime, Sigma compiler & ATT&CK/ATLAS analyzer",
    url: "https://lakewatch.localhouse.dev",
  },
];

export function resolveTools(pathname: string): ToolSpec[] | null {
  const slug = pathname.replace(/^\/+|\/+$/g, "").toLowerCase();
  if (slug === "" || slug === "all" || slug === "install" || slug === "install.sh") {
    return TOOLS;
  }
  const found = TOOLS.find(
    (t) =>
      t.id === slug ||
      t.alias === slug ||
      t.binary === slug ||
      t.crate === slug
  );
  return found ? [found] : null;
}

export function renderInstallScript(selected: ToolSpec[]): string {
  const lines: string[] = [
    "#!/bin/sh",
    "set -eu",
    "",
    "# localhouse.dev installer — checksum-verified prebuilt binaries from GitHub Releases.",
    "# Source: https://github.com/david-engelmann/localhouse",
    "# Usage:",
    "#   curl -fsSL https://get.localhouse.dev | sh",
    "#   curl -fsSL https://get.localhouse.dev/zerobusd | sh",
    "#   LOCALHOUSE_INSTALL_DIR=/usr/local/bin curl -fsSL https://get.localhouse.dev | sh",
    "",
    'INSTALL_DIR="${LOCALHOUSE_INSTALL_DIR:-$HOME/.local/bin}"',
    'mkdir -p "$INSTALL_DIR"',
    "",
    'OS="$(uname -s)"',
    'ARCH="$(uname -m)"',
    'case "${OS}-${ARCH}" in',
    '  Darwin-arm64|Darwin-aarch64) TARGET="aarch64-apple-darwin" ;;',
    '  Darwin-x86_64)               TARGET="x86_64-apple-darwin" ;;',
    '  Linux-x86_64|Linux-amd64)    TARGET="x86_64-unknown-linux-gnu" ;;',
    '  Linux-aarch64|Linux-arm64)   TARGET="aarch64-unknown-linux-gnu" ;;',
    '  *)',
    '    echo "Unsupported platform: ${OS}-${ARCH}" >&2',
    '    echo "Install via Cargo instead: cargo install <crate>" >&2',
    "    exit 1",
    "    ;;",
    "esac",
    "",
    "sha256_file() {",
    "  if command -v sha256sum >/dev/null 2>&1; then",
    '    sha256sum "$1" | awk \'{print $1}\'',
    "  elif command -v shasum >/dev/null 2>&1; then",
    '    shasum -a 256 "$1" | awk \'{print $1}\'',
    "  else",
    '    echo ""',
    "  fi",
    "}",
    "",
    'TMPDIR_LH="$(mktemp -d)"',
    'trap \'rm -rf "$TMPDIR_LH"\' EXIT INT TERM',
    "",
    "install_tool() {",
    '  repo="$1"',
    '  prefix="$2"',
    '  bin_name="$3"',
    '  checksum_mode="$4"',
    '  fallback_tag="$5"',
    '  crate_name="$6"',
    "",
    '  if [ -n "${LOCALHOUSE_VERSION:-}" ]; then',
    '    tag="$LOCALHOUSE_VERSION"',
    "  else",
    '    tag="$(curl -fsSL -H "Accept: application/vnd.github+json" "https://api.github.com/repos/${repo}/releases/latest" | sed -n \'s/.*"tag_name":[[:space:]]*"\\([^"]*\\)".*/\\1/p\' | head -n 1 || true)"',
    '    if [ -z "$tag" ]; then',
    '      tag="$fallback_tag"',
    "    fi",
    "  fi",
    "",
    '  archive="${prefix}-${tag}-${TARGET}.tar.gz"',
    '  base_url="https://github.com/${repo}/releases/download/${tag}"',
    '  out_tar="${TMPDIR_LH}/${archive}"',
    "",
    '  printf "-> Installing %s (%s for %s)...\\n" "$bin_name" "$tag" "$TARGET"',
    '  if ! curl -fsSL "${base_url}/${archive}" -o "$out_tar"; then',
    '    printf "   ! No prebuilt %s archive for %s@%s. Fallback: cargo binstall %s\\n" "$TARGET" "$bin_name" "$tag" "$crate_name" >&2',
    "    return 0",
    "  fi",
    "",
    '  expected=""',
    '  if [ "$checksum_mode" = "sums-txt" ]; then',
    '    sums_file="${TMPDIR_LH}/SHA256SUMS-${bin_name}.txt"',
    '    if curl -fsSL "${base_url}/SHA256SUMS.txt" -o "$sums_file"; then',
    '      expected="$(grep " ${archive}$" "$sums_file" | awk \'{print $1}\' | head -n 1 || true)"',
    "    fi",
    "  else",
    '    sha_file="${TMPDIR_LH}/${archive}.sha256"',
    '    if curl -fsSL "${base_url}/${archive}.sha256" -o "$sha_file"; then',
    '      expected="$(awk \'{print $1}\' "$sha_file" | head -n 1 || true)"',
    "    fi",
    "  fi",
    "",
    '  actual="$(sha256_file "$out_tar")"',
    '  if [ -n "$expected" ] && [ -n "$actual" ]; then',
    '    if [ "$expected" != "$actual" ]; then',
    '      printf "   ! SHA-256 mismatch for %s (expected %s, got %s)\\n" "$archive" "$expected" "$actual" >&2',
    "      exit 1",
    "    fi",
    '    printf "   ok sha256 verified\\n"',
    "  fi",
    "",
    '  extract_dir="${TMPDIR_LH}/extract-${bin_name}"',
    '  mkdir -p "$extract_dir"',
    '  tar -xzf "$out_tar" -C "$extract_dir"',
    '  bin_path="$(find "$extract_dir" -type f -name "$bin_name" | head -n 1 || true)"',
    '  if [ -z "$bin_path" ]; then',
    '    printf "   ! Binary %s not found inside %s\\n" "$bin_name" "$archive" >&2',
    "    exit 1",
    "  fi",
    '  chmod +x "$bin_path"',
    '  cp "$bin_path" "${INSTALL_DIR}/${bin_name}"',
    '  printf "   installed -> %s/%s\\n" "$INSTALL_DIR" "$bin_name"',
    "}",
    "",
  ];

  for (const t of selected) {
    lines.push(
      `install_tool "${t.repo}" "${t.assetPrefix}" "${t.binary}" "${t.checksumMode}" "${t.version}" "${t.crate}"`
    );
  }

  lines.push(
    "",
    'case ":$PATH:" in',
    '  *":${INSTALL_DIR}:"*) ;;',
    '  *) printf "\\nNote: add %s to your PATH:\\n  export PATH=\\"%s:\\$PATH\\"\\n" "$INSTALL_DIR" "$INSTALL_DIR" ;;',
    "esac",
    'printf "\\nDone. Explore the suite at https://localhouse.dev\\n"'
  );

  return lines.join("\n") + "\n";
}

export function handleInstallerRequest(request: Request): Response {
  const url = new URL(request.url);
  const slug = url.pathname.replace(/^\/+|\/+$/g, "").toLowerCase();

  if (slug === "json") {
    return new Response(
      JSON.stringify(
        {
          suite: "localhouse.dev",
          install_all: "curl -fsSL https://get.localhouse.dev | sh",
          tools: TOOLS,
        },
        null,
        2
      ),
      {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "public, max-age=300",
          "access-control-allow-origin": "*",
        },
      }
    );
  }

  const selected = resolveTools(url.pathname);
  if (!selected) {
    const names = TOOLS.map((t) => t.id).join(", ");
    return new Response(
      `Unknown tool "${slug}". Available: all, ${names}, json\n`,
      {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8" },
      }
    );
  }

  return new Response(renderInstallScript(selected), {
    status: 200,
    headers: {
      "content-type": "text/x-shellscript; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  });
}
