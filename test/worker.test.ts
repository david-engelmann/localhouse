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

  it("rewrites pipesql.localhouse.dev to /pipesql assets", async () => {
    const assets = mockAssets();
    const env: Env = { ASSETS: assets };

    const root = await worker.fetch(new Request("https://pipesql.localhouse.dev/"), env);
    expect(await root.text()).toBe("ASSET:/pipesql/index.html");

    const wasm = await worker.fetch(
      new Request("https://pipesql.localhouse.dev/pkg/pipesql_wasm_bg.wasm"),
      env
    );
    expect(await wasm.text()).toBe("ASSET:/pipesql/pkg/pipesql_wasm_bg.wasm");
  });

  it("serves flagship localhouse.dev directly from ASSETS", async () => {
    const env: Env = { ASSETS: mockAssets() };
    const resp = await worker.fetch(new Request("https://localhouse.dev/index.html"), env);
    expect(resp.status).toBe(200);
    expect(await resp.text()).toBe("ASSET:/index.html");
    expect(resp.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("resolves tool aliases cleanly", () => {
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

  it("rewrites GitHub Pages redirect headers back to custom subdomain", async () => {
    const origFetch = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(null, {
          status: 301,
          headers: { location: "https://david-engelmann.github.io/zerobus-local/demo/" },
        })
      )
    );
    try {
      const env: Env = { ASSETS: mockAssets() };
      const resp = await worker.fetch(new Request("https://zerobus.localhouse.dev/demo"), env);
      expect(resp.status).toBe(301);
      expect(resp.headers.get("location")).toBe("https://zerobus.localhouse.dev/demo/");
    } finally {
      vi.stubGlobal("fetch", origFetch);
    }
  });
});
