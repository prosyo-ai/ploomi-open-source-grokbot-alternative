import { describe, expect, it } from "vitest";
import { apisGuruDirectory, parseApisGuruList } from "./apis-guru-directory.js";

const LIST = {
  "example.com": {
    preferred: "2.0",
    versions: {
      "1.0": { openapiVer: "3.0.0", info: { title: "Old" }, swaggerUrl: "https://x.test/1" },
      "2.0": {
        openapiVer: "3.0.1",
        swaggerUrl: "https://api.apis.guru/v2/specs/example.com/2.0/openapi.json",
        info: {
          title: "Example Web API",
          description:
            "The [Example](https://example.com) API lets you **send** messages.\n\nMore detail follows.",
          contact: { url: "https://example.com/support" },
          "x-logo": { url: "https://api.apis.guru/v2/cache/logo/example.png" },
          "x-apisguru-categories": ["messaging"],
        },
      },
    },
  },
  "googleapis.com:gmail": {
    preferred: "v1",
    versions: {
      v1: {
        openapiVer: "3.0.0",
        swaggerUrl: "https://api.apis.guru/v2/specs/googleapis.com/gmail/v1/openapi.json",
        info: { title: "Gmail API", "x-apisguru-categories": "email" },
      },
    },
  },
  "legacy.example.com": {
    preferred: "1",
    versions: {
      "1": {
        openapiVer: "2.0",
        swaggerUrl: "https://api.apis.guru/v2/specs/legacy.example.com/1/swagger.json",
        info: { title: "Swagger only" },
      },
    },
  },
};

describe("parseApisGuruList", () => {
  it("lists each API's preferred OpenAPI 3 version with a plain first paragraph", () => {
    expect(parseApisGuruList(LIST)).toEqual([
      {
        sourceId: "apis-guru",
        externalId: "example.com",
        name: "Example Web API",
        description: "The Example API lets you send messages.",
        website: "https://example.com/support",
        logoUrl: "https://api.apis.guru/v2/cache/logo/example.png",
        categories: ["messaging"],
        method: {
          kind: "openapi",
          url: "https://api.apis.guru/v2/specs/example.com/2.0/openapi.json",
        },
        managed: false,
        vendorHost: "example.com",
        productKey: null,
      },
      {
        sourceId: "apis-guru",
        externalId: "googleapis.com:gmail",
        name: "Gmail API",
        description: "",
        website: "https://googleapis.com/",
        logoUrl: null,
        categories: ["email"],
        method: {
          kind: "openapi",
          url: "https://api.apis.guru/v2/specs/googleapis.com/gmail/v1/openapi.json",
        },
        managed: false,
        vendorHost: "googleapis.com",
        productKey: "gmail",
      },
    ]);
  });
});

describe("apisGuruDirectory", () => {
  it("asks conditionally once it has a whole read and reports a 304 as unchanged", async () => {
    const headers: Headers[] = [];
    const fetch: typeof globalThis.fetch = async (_input, init) => {
      headers.push(new Headers(init?.headers));
      return new Response(null, { status: 304 });
    };
    const result = await apisGuruDirectory({ fetch }).fetch(
      {
        etag: '"abc"',
        lastModified: "Mon, 18 Aug 2025 10:53:40 GMT",
        syncedFrom: new Date(),
        fullSyncAt: new Date(),
      },
      new AbortController().signal,
    );
    expect(result).toEqual({ kind: "unchanged" });
    expect(headers[0]?.get("if-none-match")).toBe('"abc"');
    expect(headers[0]?.get("if-modified-since")).toBe("Mon, 18 Aug 2025 10:53:40 GMT");
  });

  it("keeps the validators a full answer sends for the next sync", async () => {
    const fetch: typeof globalThis.fetch = async () =>
      Response.json(LIST, { headers: { etag: '"next"', "last-modified": "Tue" } });
    const result = await apisGuruDirectory({ fetch }).fetch(
      { etag: null, lastModified: null, syncedFrom: null, fullSyncAt: null },
      new AbortController().signal,
    );
    expect(
      result.kind === "full" && [result.listings.length, result.etag, result.lastModified],
    ).toEqual([2, '"next"', "Tue"]);
  });
});
