import { describe, expect, it } from "vitest";
import type { DirectoryListing } from "./directory-merge.js";
import { directoryBrand, mergeDirectoryListings } from "./directory-merge.js";

function mcp(externalId: string, name: string, url: string, extra: Partial<DirectoryListing> = {}) {
  return {
    sourceId: "registry",
    externalId,
    name,
    description: "",
    website: null,
    logoUrl: null,
    categories: [],
    method: { kind: "mcp", url, auth: null, headerName: null },
    managed: false,
    vendorHost: new URL(url).hostname,
    productKey: null,
    ...extra,
  } satisfies DirectoryListing;
}

function openapi(
  externalId: string,
  name: string,
  vendorHost: string,
  productKey: string | null = null,
) {
  return {
    sourceId: "openapi-list",
    externalId,
    name,
    description: "",
    website: null,
    logoUrl: null,
    categories: [],
    method: { kind: "openapi", url: `https://specs.test/${externalId}.json` },
    managed: false,
    vendorHost,
    productKey,
  } satisfies DirectoryListing;
}

function managed(slug: string, name: string, sourceId = "provider") {
  return {
    sourceId,
    externalId: slug,
    name,
    description: "",
    website: null,
    logoUrl: `https://logos.test/${slug}.png`,
    categories: [],
    method: { kind: "managed", slug },
    managed: true,
    vendorHost: null,
    productKey: null,
  } satisfies DirectoryListing;
}

/** Each entry's listings, as `source:id`, for comparing groups. */
function groups(listings: DirectoryListing[]) {
  const { entries, entryIds } = mergeDirectoryListings(listings);
  return entries.map((entry) =>
    listings
      .filter((_, index) => entryIds[index] === entry.id)
      .map(({ sourceId, externalId }) => `${sourceId}:${externalId}`),
  );
}

describe("directoryBrand", () => {
  it("drops the words every listing adds and versions", () => {
    expect(
      ["Slack", "Slack Web API", "Slack MCP Server (official)", "GitHub v3 REST API"].map(
        directoryBrand,
      ),
    ).toEqual(["slack", "slack", "slack", "github"]);
  });
});

describe("mergeDirectoryListings", () => {
  it("merges listings of one endpoint published under two names", () => {
    expect(
      groups([
        mcp("a/one", "One", "https://mcp.example.com/mcp"),
        mcp("a/two", "Two", "https://MCP.example.com/mcp/"),
      ]),
    ).toEqual([["registry:a/one", "registry:a/two"]]);
  });

  it("merges a provider's app with the MCP server and API its own domain lists", () => {
    expect(
      groups([
        managed("slack", "Slack"),
        managed("slack", "Slack", "other-provider"),
        mcp("com.slack/mcp", "Slack", "https://mcp.slack.com/mcp"),
        openapi("slack.com", "Slack Web API", "slack.com"),
        openapi("googleapis.com:gmail", "Gmail API", "googleapis.com", "gmail"),
        managed("gmail", "Gmail"),
      ]),
    ).toEqual([
      [
        "provider:slack",
        "other-provider:slack",
        "registry:com.slack/mcp",
        "openapi-list:slack.com",
      ],
      ["openapi-list:googleapis.com:gmail", "provider:gmail"],
    ]);
  });

  it("keeps a look-alike on shared hosting apart from the app it is named after", () => {
    expect(
      groups([
        managed("slack", "Slack"),
        mcp("io.github.someone/slack", "Slack", "https://slack.someone.workers.dev/mcp"),
        mcp("com.other/slack", "Slack", "https://slack.other.example/mcp"),
      ]),
    ).toEqual([
      ["provider:slack"],
      ["registry:io.github.someone/slack"],
      ["registry:com.other/slack"],
    ]);
  });

  it("keeps different apps of one publisher apart", () => {
    expect(
      groups([
        mcp("ai.vendor/research", "Vendor Research", "https://mcp.vendor.ai/research"),
        mcp("ai.vendor/graph", "Vendor Graph", "https://mcp.vendor.ai/graph"),
      ]),
    ).toHaveLength(2);
  });

  it("keeps an entry's id when a provider that also lists it is set up", () => {
    const publicOnly = mergeDirectoryListings([
      mcp("com.slack/mcp", "Slack", "https://mcp.slack.com/mcp"),
    ]);
    const withProvider = mergeDirectoryListings([
      managed("slack", "Slack"),
      mcp("com.slack/mcp", "Slack", "https://mcp.slack.com/mcp"),
    ]);
    expect(withProvider.entries.map(({ id }) => id)).toEqual(
      publicOnly.entries.map(({ id }) => id),
    );
  });

  it("shows a merged entry under the provider's name and logo and ranks it first", () => {
    const { entries } = mergeDirectoryListings([
      mcp("com.example/other", "Other Tool", "https://other.example.org/mcp"),
      mcp("com.slack/mcp", "Slack MCP", "https://mcp.slack.com/mcp"),
      managed("slack", "Slack"),
    ]);
    const [first, second] = [...entries].sort((a, b) => b.rank - a.rank);
    expect([first?.name, first?.logoUrl, first?.sources]).toEqual([
      "Slack",
      "https://logos.test/slack.png",
      ["provider", "registry"],
    ]);
    expect(second?.name).toBe("Other Tool");
  });
});
