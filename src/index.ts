import { handleInstallerRequest } from "./installer";

export interface Env {
  ASSETS: Fetcher;
}

const STATIC_EXT_RE = /\.(?:js|mjs|css|wasm|png|jpe?g|gif|svg|webp|ico|json|woff2?|ttf|map|txt)$/i;

const ICEGAUGE_REPORTS_ORIGIN = "https://david-engelmann.github.io";
const ICEGAUGE_REPORTS_BASE = "/icegauge";

function withSecurityHeaders(response: Response, extraCache?: string): Response {
  const headers = new Headers(response.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set(
    "strict-transport-security",
    "max-age=31536000; includeSubDomains"
  );
  if (extraCache && !headers.has("cache-control")) {
    headers.set("cache-control", extraCache);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function proxyIcegaugeReports(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const upstreamUrl = new URL(
    `${ICEGAUGE_REPORTS_BASE}${reqUrl.pathname}${reqUrl.search}`,
    ICEGAUGE_REPORTS_ORIGIN
  );
  const upstreamResp = await fetch(upstreamUrl.toString(), {
    method: request.method,
    headers: {
      accept: request.headers.get("accept") ?? "*/*",
      "user-agent": "localhouse-edge-router/0.2",
    },
    redirect: "manual",
  });
  return withSecurityHeaders(upstreamResp, "public, max-age=300");
}

function serveSpaShell(request: Request, url: URL, env: Env): Promise<Response> {
  const shellUrl = new URL("/index.html", url.origin);
  return env.ASSETS.fetch(
    new Request(shellUrl.toString(), {
      method: request.method,
      headers: request.headers,
    })
  ).then((resp) => withSecurityHeaders(resp, "public, max-age=60"));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();

    if (host === "www.localhouse.dev") {
      return withSecurityHeaders(
        Response.redirect(
          `https://localhouse.dev${url.pathname}${url.search}`,
          301
        )
      );
    }

    if (host === "get.localhouse.dev") {
      return withSecurityHeaders(handleInstallerRequest(request));
    }

    // Preserve raw downloadable Iceberg conformance reports on icegauge.localhouse.dev/reports/*
    if (
      host === "icegauge.localhouse.dev" &&
      url.pathname.startsWith("/reports/")
    ) {
      return proxyIcegaugeReports(request);
    }

    // Serve real static assets (JS, CSS, WASM, images, fonts, JSON) directly.
    if (STATIC_EXT_RE.test(url.pathname)) {
      // Allow /pipesql/pkg/... or /pkg/... on pipesql.localhouse.dev
      const assetPath =
        host === "pipesql.localhouse.dev" && url.pathname.startsWith("/pkg/")
          ? `/pipesql${url.pathname}`
          : url.pathname;
      const assetUrl = new URL(assetPath + url.search, url.origin);
      const assetResp = await env.ASSETS.fetch(
        new Request(assetUrl.toString(), {
          method: request.method,
          headers: request.headers,
        })
      );
      const cache = url.pathname.endsWith(".wasm")
        ? "public, max-age=3600"
        : "public, max-age=300";
      return withSecurityHeaders(assetResp, cache);
    }

    // Every product hostname & SPA route renders the unified React flagship studio shell.
    return serveSpaShell(request, url, env);
  },
};
