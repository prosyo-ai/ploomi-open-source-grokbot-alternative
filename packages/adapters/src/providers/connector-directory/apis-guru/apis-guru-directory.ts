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

const LIST_URL = "https://api.apis.guru/v2/list.json";
const LIST_MAX_BYTES = 64 * 1024 * 1024;

/**
 * The APIs.guru OpenAPI directory: public web APIs with a machine-readable description. Its
 * directory is published under CC0. Only OpenAPI 3 descriptions are listed, since those are the
 * ones the OpenAPI source form can import.
 */
export function apisGuruDirectory(
  options: { fetch?: typeof globalThis.fetch } = {},
): ConnectorDirectorySource {
  return {
    id: "apis-guru",
    label: "APIs.guru",
    homepage: "https://apis.guru",
    async fetch(state: DirectorySyncState, signal: AbortSignal): Promise<DirectoryFetch> {
      const headers: Record<string, string> = {};
      // Asked conditionally only once the stored listings came from a whole read.
      if (state.fullSyncAt && state.etag) headers["if-none-match"] = state.etag;
      if (state.fullSyncAt && state.lastModified) headers["if-modified-since"] = state.lastModified;
      const response = await readDirectoryJson(LIST_URL, {
        signal,
        maxBytes: LIST_MAX_BYTES,
        headers,
        fetch: options.fetch,
      });
      if (!response) return { kind: "unchanged" };
      return {
        kind: "full",
        listings: parseApisGuruList(response.body),
        etag: response.headers.get("etag"),
        lastModified: response.headers.get("last-modified"),
      };
    },
  };
}

/** One listing per API, from its preferred version, when that version is OpenAPI 3. */
export function parseApisGuruList(list: unknown): DirectoryListing[] {
  if (!isRecord(list)) throw new Error("APIs.guru answered without an API list");
  return Object.entries(list).flatMap(([key, api]): DirectoryListing[] => {
    if (!isRecord(api) || !isRecord(api.versions) || typeof api.preferred !== "string") return [];
    const version = api.versions[api.preferred];
    if (!isRecord(version) || !isRecord(version.info)) return [];
    if (typeof version.openapiVer !== "string" || !version.openapiVer.startsWith("3.")) return [];
    const specUrl = directoryHttpsUrl(version.swaggerUrl);
    if (!specUrl) return [];
    const info = version.info;
    const [provider = key, service] = key.split(":");
    const logo = isRecord(info["x-logo"]) ? directoryHttpsUrl(info["x-logo"].url) : null;
    return [
      {
        sourceId: "apis-guru",
        externalId: key,
        name: directoryText(info.title, 120) ?? key,
        description: plainDescription(info.description),
        website:
          directoryHttpsUrl(isRecord(info.contact) ? info.contact.url : undefined) ??
          directoryHttpsUrl(`https://${provider}`),
        logoUrl: logo && !logo.toLowerCase().endsWith(".svg") ? logo : null,
        categories: stringList(info["x-apisguru-categories"]),
        method: { kind: "openapi", url: specUrl },
        managed: false,
        vendorHost: provider,
        productKey: service ? service.toLowerCase().replace(/[^a-z0-9]+/g, "") : null,
      },
    ];
  });
}

/** Descriptions are Markdown, often pages long: the first paragraph, as plain text. */
function plainDescription(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value
    .replace(/!\[[^\]]*]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/[#*_`>]+/g, "")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .find(Boolean);
  return directoryText(text, 500) ?? "";
}

/** Some entries give one category as a bare string. */
function stringList(value: unknown): string[] {
  const values = typeof value === "string" ? [value] : Array.isArray(value) ? value : [];
  return values.filter((item): item is string => typeof item === "string" && item.length > 1);
}
