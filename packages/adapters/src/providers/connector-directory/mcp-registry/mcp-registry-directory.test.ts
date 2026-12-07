import { describe, expect, it } from "vitest";
import { mcpRegistryDirectory, parseRegistryServers } from "./mcp-registry-directory.js";

const OFFICIAL = "io.modelcontextprotocol.registry/official";

function server(
  name: string,
  fields: Record<string, unknown>,
  meta: { status?: string; isLatest?: boolean } = {},
) {
  return {
    server: { name, version: "1.0.0", ...fields },
    _meta: { [OFFICIAL]: { status: meta.status ?? "active", isLatest: meta.isLatest ?? true } },
  };
}

const remote = (url: string, extra: Record<string, unknown> = {}) => ({
  remotes: [{ type: "streamable-http", url, ...extra }],
});

describe("parseRegistryServers", () => {
  it("lists a server's streamable HTTP endpoint with its title, website and raster icon", () => {
    const { listings } = parseRegistryServers([
      server("com.example/notes", {
        title: "Example Notes",
        description: "Read and write   notes.",
        websiteUrl: "https://example.com",
        icons: [
          { src: "https://example.com/icon.svg", mimeType: "image/svg+xml" },
          { src: "https://example.com/icon.png", mimeType: "image/png" },
        ],
        remotes: [
          { type: "sse", url: "https://example.com/sse" },
          { type: "streamable-http", url: "https://mcp.example.com/mcp" },
        ],
      }),
    ]);
    expect(listings).toEqual([
      {
        sourceId: "mcp-registry",
        externalId: "com.example/notes",
        name: "Example Notes",
        description: "Read and write notes.",
        website: "https://example.com/",
        logoUrl: "https://example.com/icon.png",
        categories: [],
        method: { kind: "mcp", url: "https://mcp.example.com/mcp", auth: null, headerName: null },
        managed: false,
        vendorHost: "mcp.example.com",
        productKey: null,
      },
    ]);
  });

  it("names a server without a title after its last name segment, as words", () => {
    const { listings } = parseRegistryServers([
      server("io.github.someone/weather-mcp", remote("https://weather.example.org/mcp")),
    ]);
    expect(listings[0]?.name).toBe("Weather");
  });

  it("reads a required header as the credential the MCP form asks for", () => {
    const { listings } = parseRegistryServers([
      server(
        "com.example/bearer",
        remote("https://a.example.com/mcp", {
          headers: [{ name: "Authorization", isRequired: true }],
        }),
      ),
      server(
        "com.example/key",
        remote("https://b.example.com/mcp", {
          headers: [
            { name: "X-Optional", isRequired: false },
            { name: "X-Api-Key", isRequired: true },
          ],
        }),
      ),
    ]);
    expect(listings.map(({ method }) => method)).toEqual([
      { kind: "mcp", url: "https://a.example.com/mcp", auth: "bearer", headerName: null },
      { kind: "mcp", url: "https://b.example.com/mcp", auth: "header", headerName: "X-Api-Key" },
    ]);
  });

  it("removes a server nobody can add as it is listed", () => {
    const { listings, removed } = parseRegistryServers([
      server("com.example/tunnel", remote("https://abc.trycloudflare.com/mcp")),
      server("com.example/template", remote("https://{tenant}.example.com/mcp")),
      server("com.example/plain-http", remote("http://example.com/mcp")),
      server("com.example/address", remote("https://203.0.113.7/mcp")),
      server("com.example/sse", { remotes: [{ type: "sse", url: "https://example.com/sse" }] }),
      server("com.example/package", { packages: [{ registryType: "npm", identifier: "x" }] }),
    ]);
    expect(listings).toEqual([]);
    expect(removed).toHaveLength(6);
  });

  it("keeps only the latest active version from a change feed", () => {
    const { listings, removed } = parseRegistryServers([
      server("com.example/a", remote("https://a.example.com/old"), { isLatest: false }),
      server("com.example/a", remote("https://a.example.com/mcp")),
      server("com.example/b", remote("https://b.example.com/mcp"), { status: "deleted" }),
      server("com.example/c", remote("https://c.example.com/mcp"), { status: "deprecated" }),
    ]);
    expect(
      listings.map(({ externalId, method }) => [externalId, method.kind === "mcp" && method.url]),
    ).toEqual([["com.example/a", "https://a.example.com/mcp"]]);
    expect(removed).toEqual(["com.example/b", "com.example/c"]);
  });
});

describe("mcpRegistryDirectory", () => {
  function fakeRegistry(pages: unknown[][]) {
    const urls: URL[] = [];
    const fetch: typeof globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      urls.push(url);
      const index = Number(url.searchParams.get("cursor") ?? 0);
      const next = index + 1 < pages.length ? String(index + 1) : undefined;
      return Response.json({ servers: pages[index], metadata: { nextCursor: next } });
    };
    return { urls, fetch };
  }
  const state = { etag: null, lastModified: null, syncedFrom: null, fullSyncAt: null };

  it("reads every page of latest versions on a first sync", async () => {
    const registry = fakeRegistry([
      [server("com.example/a", remote("https://a.example.com/mcp"))],
      [server("com.example/b", remote("https://b.example.com/mcp"))],
    ]);
    const result = await mcpRegistryDirectory({ fetch: registry.fetch }).fetch(
      state,
      new AbortController().signal,
    );
    expect(result.kind).toBe("full");
    expect(result.kind === "full" && result.listings.map(({ externalId }) => externalId)).toEqual([
      "com.example/a",
      "com.example/b",
    ]);
    expect(registry.urls.map((url) => url.searchParams.get("version"))).toEqual([
      "latest",
      "latest",
    ]);
  });

  it("asks for changes since an hour before the last sync, deleted servers included", async () => {
    const registry = fakeRegistry([
      [server("com.example/gone", remote("https://g.example.com/mcp"), { status: "deleted" })],
    ]);
    const now = new Date("2026-12-02T12:00:00Z");
    const result = await mcpRegistryDirectory({ fetch: registry.fetch, now: () => now }).fetch(
      { ...state, syncedFrom: new Date("2026-12-02T06:00:00Z"), fullSyncAt: now },
      new AbortController().signal,
    );
    expect(result).toEqual({ kind: "changes", listings: [], removed: ["com.example/gone"] });
    expect(registry.urls[0]?.searchParams.get("updated_since")).toBe("2026-12-02T05:00:00.000Z");
    expect(registry.urls[0]?.searchParams.get("include_deleted")).toBe("true");
  });
});
