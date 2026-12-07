import { McpRemoteEndpointSchema } from "@ploomi/contracts";
import { isRecord } from "@ploomi/core";
import type { DirectoryListing } from "../../../integrations/directory/directory-merge.js";
import type {
  ConnectorDirectorySource,
  DirectoryFetch,
  DirectorySyncState,
} from "../../../integrations/directory/directory-source.js";
import {
  directoryHttpsUrl,
  directoryText,
  readDirectoryJson,
} from "../../../integrations/directory/directory-source.js";

const BASE_URL = "https://registry.modelcontextprotocol.io/v0.1/servers";
const PAGE_SIZE = 100;
/** Far past the registry's size; a cursor that never ends stops here. */
const MAX_PAGES = 3_000;
const PAGE_MAX_BYTES = 8 * 1024 * 1024;
/** Changes are read since the last sync's start, less this, so a clock skew loses nothing. */
const OVERLAP_MS = 60 * 60_000;
/** A full read now and then drops whatever the change feed missed. */
const FULL_SYNC_EVERY_MS = 7 * 24 * 60 * 60_000;
const OFFICIAL_META = "io.modelcontextprotocol.registry/official";

/**
 * Tunnel services hand out short-lived addresses for a developer's own machine. A listing
 * there stops answering once its author closes the tunnel, so it is never offered.
 */
const TUNNEL_SITES = [
  "trycloudflare.com",
  "lhr.life",
  "localhost.run",
  "ngrok.io",
  "ngrok.app",
  "ngrok-free.app",
  "ngrok-free.dev",
  "ngrok.dev",
  "loca.lt",
  "localtunnel.me",
  "serveo.net",
  "serveousercontent.com",
  "pinggy.link",
  "pinggy.io",
  "devtunnels.ms",
  "tunnelmole.net",
  "bore.pub",
  "app.github.dev",
  "gitpod.io",
  "csb.app",
];

/**
 * The official MCP Registry: published MCP servers, with the remote endpoints people can add.
 * Its data is dedicated to the public domain (CC0). It moderates very little, so every entry
 * stays unverified and goes through the usual add and approval flow.
 */
export function mcpRegistryDirectory(
  options: { fetch?: typeof globalThis.fetch; now?: () => Date } = {},
): ConnectorDirectorySource {
  return {
    id: "mcp-registry",
    label: "Official MCP Registry",
    homepage: "https://registry.modelcontextprotocol.io",
    async fetch(state: DirectorySyncState, signal: AbortSignal): Promise<DirectoryFetch> {
      const now = options.now?.() ?? new Date();
      const full =
        !state.syncedFrom ||
        !state.fullSyncAt ||
        now.getTime() - state.fullSyncAt.getTime() > FULL_SYNC_EVERY_MS;
      // Each page is read into listings as it comes, so the raw pages are never all held at once.
      const parsed = registryParse();
      let cursor: string | undefined;
      for (let page = 0; ; page += 1) {
        if (page >= MAX_PAGES) throw new Error("The MCP Registry listing did not end");
        const url = new URL(BASE_URL);
        url.searchParams.set("limit", String(PAGE_SIZE));
        if (full) url.searchParams.set("version", "latest");
        else {
          const since = new Date(state.syncedFrom!.getTime() - OVERLAP_MS);
          url.searchParams.set("updated_since", since.toISOString());
          url.searchParams.set("include_deleted", "true");
        }
        if (cursor) url.searchParams.set("cursor", cursor);
        const response = await readDirectoryJson(url, {
          signal,
          maxBytes: PAGE_MAX_BYTES,
          fetch: options.fetch,
        });
        const body = response?.body;
        if (!isRecord(body) || !Array.isArray(body.servers)) {
          throw new Error("The MCP Registry answered without a server list");
        }
        parsed.add(body.servers);
        const next = isRecord(body.metadata) ? body.metadata.nextCursor : undefined;
        if (typeof next !== "string" || !next || body.servers.length === 0) break;
        cursor = next;
      }
      const { listings, removed } = parsed.result();
      return full ? { kind: "full", listings } : { kind: "changes", listings, removed };
    },
  };
}

/**
 * The listings of the servers' latest versions, and the names whose latest version was deleted,
 * deprecated or has nothing people can add. Older versions in a change feed are left out.
 */
export function parseRegistryServers(servers: readonly unknown[]) {
  const parsed = registryParse();
  parsed.add(servers);
  return parsed.result();
}

/** Reads registry pages in order; a later version of a name replaces an earlier one. */
function registryParse() {
  const listings = new Map<string, DirectoryListing>();
  const removed = new Set<string>();
  return {
    add(servers: readonly unknown[]) {
      for (const item of servers) {
        if (!isRecord(item) || !isRecord(item.server)) continue;
        const meta = isRecord(item._meta) ? item._meta[OFFICIAL_META] : undefined;
        const name = directoryText(item.server.name, 200);
        if (!name || !isRecord(meta) || meta.isLatest !== true) continue;
        const listing = meta.status === "active" ? registryListing(name, item.server) : undefined;
        if (listing) {
          listings.set(name, listing);
          removed.delete(name);
        } else {
          listings.delete(name);
          removed.add(name);
        }
      }
    },
    result(): { listings: DirectoryListing[]; removed: string[] } {
      return { listings: [...listings.values()], removed: [...removed] };
    },
  };
}

function registryListing(
  name: string,
  server: Record<string, unknown>,
): DirectoryListing | undefined {
  const remote = (Array.isArray(server.remotes) ? server.remotes : [])
    .filter(isRecord)
    .find((candidate) => candidate.type === "streamable-http" && addableEndpoint(candidate.url));
  if (!remote) return undefined;
  const url = new URL(remote.url as string);
  const title =
    directoryText(server.title, 120) ?? readableName(name.slice(name.lastIndexOf("/") + 1));
  return {
    sourceId: "mcp-registry",
    externalId: name,
    name: title,
    description: directoryText(server.description, 500) ?? "",
    website: directoryHttpsUrl(server.websiteUrl),
    logoUrl: rasterIcon(server.icons),
    categories: [],
    method: { kind: "mcp", url: url.href, ...remoteAuth(remote.headers) },
    managed: false,
    vendorHost: url.hostname,
    productKey: null,
  };
}

/** A server name's last segment as words, without the "mcp" and "server" every name repeats. */
function readableName(segment: string): string {
  const words = segment.split(/[-_.\s]+/).filter((word) => word && !/^(mcp|server)$/i.test(word));
  const text = words.length ? words.join(" ") : segment;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** An https endpoint the MCP form accepts as it is: no template to fill in, no tunnel. */
function addableEndpoint(value: unknown): boolean {
  const url = directoryHttpsUrl(value);
  if (!url || /[{}]|%7b|%7d/i.test(url) || !McpRemoteEndpointSchema.safeParse(url).success) {
    return false;
  }
  const host = new URL(url).hostname;
  if (/^[\d.]+$/.test(host) || host.startsWith("[") || host === "localhost") return false;
  return !TUNNEL_SITES.some((site) => host === site || host.endsWith(`.${site}`));
}

/** The credential the server asks for in a required header, as the MCP form chooses it. */
function remoteAuth(headers: unknown): {
  auth: "bearer" | "header" | null;
  headerName: string | null;
} {
  const required = (Array.isArray(headers) ? headers : [])
    .filter(isRecord)
    .find((header) => header.isRequired === true && typeof header.name === "string");
  const name = typeof required?.name === "string" ? required.name.trim() : "";
  if (!name) return { auth: null, headerName: null };
  if (name.toLowerCase() === "authorization") return { auth: "bearer", headerName: null };
  return /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)
    ? { auth: "header", headerName: name }
    : { auth: null, headerName: null };
}

/** A raster icon: SVG can carry script, and the logo cache only takes images it can decode. */
function rasterIcon(icons: unknown): string | null {
  for (const icon of Array.isArray(icons) ? icons : []) {
    if (!isRecord(icon)) continue;
    const src = directoryHttpsUrl(icon.src);
    const type = typeof icon.mimeType === "string" ? icon.mimeType.toLowerCase() : "";
    if (src && !type.includes("svg") && !new URL(src).pathname.toLowerCase().endsWith(".svg")) {
      return src;
    }
  }
  return null;
}
