import { describe, expect, it, vi } from "vitest";
import worker, { Env } from "../src/index";
import { TOOLS, resolveTools } from "../src/installer";

function mockAssets() {
  return {
    fetch: vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      return new Response(`ASSET:${new URL(url).pathname}`, { status: 200 });
    }),
  } as unknown as Fetcher;
}

describe("localhouse edge router", () => {
  it("redirects www.localhouse.dev to apex with 301", async () => {
    const env: Env = { ASSETS: mockAssets() };
    const resp = await worker.fetch(new Request("https://www.localhouse.dev/pipesql?foo=1"), env);
    expect(resp.status).toBe(301);
    expect(resp.headers.get("location")).toBe("https://localhouse.dev/pipesql?foo=1");
  });

  it("serves full installer script on get.localhouse.dev", async () => {
    const env: Env = { ASSETS: mockAssets() };
    const resp = await worker.fetch(new Request("https://get.localhouse.dev/"), env);
    expect(resp.status).toBe(200);
    expect(resp.headers.get("content-type")).toContain("text/x-shellscript");
    const body = await resp.text();
    expect(body).toContain("#!/bin/sh");
    for (const tool of TOOLS) {
      expect(body).toContain(tool.repo);
    }
  });

  it("serves single tool installer and /json catalog", async () => {
    const env: Env = { ASSETS: mockAssets() };
    const single = await worker.fetch(new Request("https://get.localhouse.dev/zerobusd"), env);
    expect(single.status).toBe(200);
    const script = await single.text();
    expect(script).toContain("david-engelmann/zerobus-local");
    expect(script).not.toContain("david-engelmann/lakewatch-local");

    const jsonResp = await worker.fetch(new Request("https://get.localhouse.dev/json"), env);
    expect(jsonResp.status).toBe(200);
    const data = (await jsonResp.json()) as { tools: unknown[] };
    expect(data.tools).toHaveLength(5);

    const missing = await worker.fetch(new Request("https://get.localhouse.dev/nope"), env);
    expect(missing.status).toBe(404);
  });

  it("serves unified SPA shell for apex and product subdomains", async () => {
    const env: Env = { ASSETS: mockAssets() };
    for (const u of [
      "https://localhouse.dev/",
      "https://localhouse.dev/sandbox",
      "https://pipesql.localhouse.dev/",
      "https://zerobus.localhouse.dev/",
      "https://zerobus.localhouse.dev/demo.html",
      "https://icegauge.localhouse.dev/",
      "https://lakewatch.localhouse.dev/",
      "https://opensharing.localhouse.dev/",
    ]) {
      const resp = await worker.fetch(new Request(u), env);
      expect(resp.status).toBe(200);
      expect(await resp.text()).toBe("ASSET:/index.html");
      expect(resp.headers.get("x-content-type-options")).toBe("nosniff");
    }
  });

  it("serves static WASM and assets directly", async () => {
    const env: Env = { ASSETS: mockAssets() };
    const wasm = await worker.fetch(
      new Request("https://pipesql.localhouse.dev/pipesql/pkg/pipesql_wasm_bg.wasm"),
      env
    );
    expect(await wasm.text()).toBe("ASSET:/pipesql/pkg/pipesql_wasm_bg.wasm");

    const legacyWasm = await worker.fetch(
      new Request("https://pipesql.localhouse.dev/pkg/pipesql_wasm_bg.wasm"),
      env
    );
    expect(await legacyWasm.text()).toBe("ASSET:/pipesql/pkg/pipesql_wasm_bg.wasm");
  });

  it("resolves tool aliases and real crate names cleanly", () => {
    expect(resolveTools("/zerobus")?.[0].id).toBe("zerobusd");
    expect(resolveTools("/pipesql-cli")?.[0].id).toBe("pipesql");
    expect(resolveTools("/opensharing-cli")?.[0].id).toBe("opensharing");
    expect(resolveTools("/icegauge-cli")?.[0].id).toBe("icegauge");
    expect(resolveTools("/lakewatch-local")?.[0].id).toBe("lakewatch");
    expect(resolveTools("/lw-cli")?.[0].id).toBe("lakewatch");
    expect(resolveTools("/unknown")).toBeNull();
    expect(TOOLS.find((t) => t.id === "icegauge")?.crate).toBe("icegauge-cli");
    expect(TOOLS.find((t) => t.id === "lakewatch")?.crate).toBe("lw-cli");
  });

  it("proxies icegauge /reports/* to GitHub Pages raw reports", async () => {
    const origFetch = globalThis.fetch;
    const mockFetch = vi.fn(async () => new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal("fetch", mockFetch);
    try {
      const env: Env = { ASSETS: mockAssets() };
      const resp = await worker.fetch(
        new Request("https://icegauge.localhouse.dev/reports/databricks-uc-results.json"),
        env
      );
      expect(resp.status).toBe(200);
      expect(mockFetch).toHaveBeenCalledWith(
        "https://david-engelmann.github.io/icegauge/reports/databricks-uc-results.json",
        expect.anything()
      );
    } finally {
      vi.stubGlobal("fetch", origFetch);
    }
  });
});
