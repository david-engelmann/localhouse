import { handleInstallerRequest } from "./installer";

export interface Env {
  ASSETS: Fetcher;
}

const PAGES_PROXY_MAP: Record<string, { origin: string; basePath: string }> = {
  "zerobus.localhouse.dev": {
    origin: "https://david-engelmann.github.io",
    basePath: "/zerobus-local",
  },
  "lakewatch.localhouse.dev": {
    origin: "https://david-engelmann.github.io",
    basePath: "/lakewatch-local",
  },
  "opensharing.localhouse.dev": {
    origin: "https://david-engelmann.github.io",
    basePath: "/opensharing-rs",
  },
  "icegauge.localhouse.dev": {
    origin: "https://david-engelmann.github.io",
    basePath: "/icegauge",
  },
};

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

async function proxyGitHubPages(
  request: Request,
  host: string,
  target: { origin: string; basePath: string }
): Promise<Response> {
  const reqUrl = new URL(request.url);
  const path = reqUrl.pathname.startsWith("/")
    ? reqUrl.pathname
    : `/${reqUrl.pathname}`;
  const upstreamUrl = new URL(
    `${target.basePath}${path}${reqUrl.search}`,
    target.origin
  );

  const upstreamResp = await fetch(upstreamUrl.toString(), {
    method: request.method,
    headers: {
      accept: request.headers.get("accept") ?? "*/*",
      "user-agent": "localhouse-edge-router/0.1",
    },
    redirect: "manual",
  });

  // Rewrite GitHub Pages trailing-slash redirects back to the custom subdomain.
  const location = upstreamResp.headers.get("location");
  if (location && upstreamResp.status >= 300 && upstreamResp.status < 400) {
    const locUrl = new URL(location, upstreamUrl);
    if (
      locUrl.origin === target.origin &&
      locUrl.pathname.startsWith(target.basePath)
    ) {
      const stripped =
        locUrl.pathname.slice(target.basePath.length) || "/";
      const rewritten = new Headers(upstreamResp.headers);
      rewritten.set("location", `https://${host}${stripped}${locUrl.search}`);
      return withSecurityHeaders(
        new Response(null, {
          status: upstreamResp.status,
          headers: rewritten,
        })
      );
    }
  }

  return withSecurityHeaders(upstreamResp, "public, max-age=300");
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

    const proxyTarget = PAGES_PROXY_MAP[host];
    if (proxyTarget) {
      return proxyGitHubPages(request, host, proxyTarget);
    }

    if (host === "pipesql.localhouse.dev") {
      const rewrittenPath =
        url.pathname === "/" || url.pathname === "/index.html"
          ? "/pipesql/index.html"
          : `/pipesql${url.pathname}`;
      const assetUrl = new URL(rewrittenPath + url.search, url.origin);
      const assetResp = await env.ASSETS.fetch(
        new Request(assetUrl.toString(), { method: request.method, headers: request.headers })
      );
      return withSecurityHeaders(assetResp);
    }

    const apexPath = url.pathname === "/" ? "/index.html" : url.pathname;
    const apexUrl = new URL(apexPath + url.search, url.origin);
    const resp = await env.ASSETS.fetch(
      new Request(apexUrl.toString(), { method: request.method, headers: request.headers })
    );
    return withSecurityHeaders(resp);
  },
};
