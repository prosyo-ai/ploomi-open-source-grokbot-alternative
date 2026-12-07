import { createHash } from "node:crypto";
import type { DirectoryCategory } from "@ploomi/core";
import { directoryCategories } from "@ploomi/core";
import { hostSite, registrableDomain } from "@ploomi/core/egress";

export type DirectoryListingMethod =
  | { kind: "managed"; slug: string }
  | {
      kind: "mcp";
      url: string;
      auth: "none" | "bearer" | "header" | "oauth" | null;
      headerName: string | null;
    }
  | { kind: "openapi"; url: string };

/** One app or tool as one directory lists it. */
export type DirectoryListing = {
  sourceId: string;
  /** Unique within its source and stable across syncs. */
  externalId: string;
  name: string;
  description: string;
  website: string | null;
  logoUrl: string | null;
  /** The source's own category words. */
  categories: string[];
  method: DirectoryListingMethod;
  /** Offered by a provider the operator configured, rather than a public directory. */
  managed: boolean;
  /** The host the listing's vendor answers at, which says whose product it is. */
  vendorHost: string | null;
  /** The source's own product id, such as the service in `googleapis.com:gmail`. */
  productKey: string | null;
};

export type DirectoryEntryRecord = {
  id: string;
  name: string;
  description: string;
  website: string | null;
  logoUrl: string | null;
  categories: DirectoryCategory[];
  /** Source ids of its listings, so entries only an unconfigured provider offers can be hidden. */
  sources: string[];
  rank: number;
};

const NOISE_WORDS = new Set([
  "mcp",
  "server",
  "servers",
  "api",
  "apis",
  "rest",
  "web",
  "official",
  "connector",
  "integration",
  "remote",
  "the",
  "for",
  "tools",
]);

/**
 * The brand a name stands for: lowercase letters and digits, without the words every listing
 * adds ("MCP server", "Web API") or version numbers.
 */
export function directoryBrand(name: string): string {
  const head =
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ")
      .split(/\s[-|:]\s|:\s/)[0] ?? "";
  return head
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !NOISE_WORDS.has(word) && !/^v\d+$/.test(word))
    .join("");
}

/** An endpoint as listings compare it: host lowercased, no fragment, no trailing slash. */
export function endpointKey(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/+$/, "")}${parsed.search}`;
  } catch {
    return url.trim();
  }
}

/** The site a vendor host belongs to, and whether it is a domain someone registered for itself. */
function vendorSite(host: string | null) {
  const site = host ? hostSite(host) : undefined;
  return site && host ? { site, registered: registrableDomain(host) === site } : undefined;
}

const KIND_ORDER = { managed: 0, mcp: 1, openapi: 2 } as const;

function listingKey(listing: DirectoryListing): string {
  return `${listing.sourceId}:${listing.externalId}`;
}

/** A stable id for the entry a listing anchors. */
export function directoryEntryId(anchor: DirectoryListing): string {
  return createHash("sha256").update(listingKey(anchor)).digest("base64url").slice(0, 22);
}

/**
 * Merges listings of the same app into one entry each and says which entry each listing joined.
 * Listings merge when they share an endpoint, when one vendor site lists the same brand twice,
 * or when a provider's app has the brand a registered domain is named for. A shared host (one
 * site per tenant, like a serverless subdomain) never names a brand, so a listing there merges
 * only with listings of its own site.
 */
export function mergeDirectoryListings(listings: readonly DirectoryListing[]): {
  entries: DirectoryEntryRecord[];
  entryIds: string[];
} {
  const parent = listings.map((_, index) => index);
  const find = (index: number): number => {
    let at = index;
    while (parent[at] !== at) {
      parent[at] = parent[parent[at]!]!;
      at = parent[at]!;
    }
    return at;
  };
  const firstWith = new Map<string, number>();
  const join = (key: string, index: number) => {
    const first = firstWith.get(key);
    if (first === undefined) {
      firstWith.set(key, index);
      return;
    }
    const [left, right] = [find(first), find(index)];
    if (left !== right) parent[Math.max(left, right)] = Math.min(left, right);
  };
  listings.forEach((listing, index) => {
    if (listing.method.kind !== "managed") {
      join(`endpoint:${listing.method.kind}:${endpointKey(listing.method.url)}`, index);
    }
    const brand = directoryBrand(listing.name);
    if (!brand) return;
    if (listing.managed) {
      join(`brand:${brand}`, index);
      return;
    }
    const vendor = vendorSite(listing.vendorHost);
    if (!vendor) return;
    join(`site:${vendor.site}:${brand}`, index);
    const label = vendor.site.split(".")[0];
    if (vendor.registered && (label === brand || listing.productKey === brand)) {
      join(`brand:${brand}`, index);
    }
  });

  const groups = new Map<number, number[]>();
  listings.forEach((_, index) => {
    const root = find(index);
    const members = groups.get(root);
    if (members) members.push(index);
    else groups.set(root, [index]);
  });
  const entryIds = new Array<string>(listings.length);
  const entries: DirectoryEntryRecord[] = [];
  for (const members of groups.values()) {
    const group = members.map((index) => listings[index]!);
    const display = [...group].sort(
      (a, b) =>
        KIND_ORDER[a.method.kind] - KIND_ORDER[b.method.kind] ||
        Number(Boolean(b.logoUrl)) - Number(Boolean(a.logoUrl)) ||
        listingKey(a).localeCompare(listingKey(b)),
    );
    // A public listing anchors the id, so it holds whether or not a provider is configured.
    const anchor =
      group
        .filter((listing) => !listing.managed)
        .sort((a, b) => listingKey(a).localeCompare(listingKey(b)))[0] ?? display[0]!;
    const id = directoryEntryId(anchor);
    for (const index of members) entryIds[index] = id;
    const lead = display[0]!;
    const description = display.find((listing) => listing.description)?.description ?? "";
    const logoUrl = display.find((listing) => listing.logoUrl)?.logoUrl ?? null;
    const kinds = new Set(group.map((listing) => listing.method.kind));
    const vendorHosted = group.some(
      (listing) => listing.method.kind === "mcp" && vendorSite(listing.vendorHost)?.registered,
    );
    entries.push({
      id,
      name: lead.name,
      description,
      website: display.find((listing) => listing.website)?.website ?? null,
      logoUrl,
      categories: directoryCategories(
        group.flatMap((listing) => listing.categories),
        `${lead.name} ${description}`,
      ),
      sources: [...new Set(group.map((listing) => listing.sourceId))].sort(),
      rank:
        (group.some((listing) => listing.managed) ? 1000 : 0) +
        (kinds.size - 1) * 100 +
        (vendorHosted ? 50 : 0) +
        (logoUrl ? 20 : 0) +
        (description.length >= 40 ? 10 : 0),
    });
  }
  return { entries, entryIds };
}
