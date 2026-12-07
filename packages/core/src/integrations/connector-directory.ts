import type { ConnectorDirectoryEntry, ConnectorDirectoryMethod } from "@ploomi/contracts";
import type { CatalogMcpServer } from "./integration-catalog.js";
import { PLUGIN_CATEGORIES } from "./plugin-catalog.js";

export type DirectoryManagedMethod = Extract<ConnectorDirectoryMethod, { kind: "managed" }>;
export type DirectorySourceMethod = Extract<ConnectorDirectoryMethod, { kind: "mcp" | "openapi" }>;

/**
 * A directory entry's ways to connect: signing in through the app provider this server set up,
 * and each MCP server or OpenAPI description a public directory lists for it.
 */
export function directoryEntryMethods(entry: Pick<ConnectorDirectoryEntry, "methods">): {
  managed: DirectoryManagedMethod | undefined;
  sources: DirectorySourceMethod[];
} {
  return {
    managed: entry.methods.find(
      (method): method is DirectoryManagedMethod => method.kind === "managed",
    ),
    sources: entry.methods.filter(
      (method): method is DirectorySourceMethod => method.kind !== "managed",
    ),
  };
}

/** The MCP form's prefill for a server a directory lists for an entry. */
export function directoryMcpServer(
  entry: Pick<ConnectorDirectoryEntry, "name">,
  method: Extract<ConnectorDirectoryMethod, { kind: "mcp" }>,
): CatalogMcpServer {
  return {
    name: entry.name,
    source: method.url,
    auth: method.auth ? { type: method.auth, headerName: method.headerName, note: null } : null,
  };
}

/** What the connector directory files apps under, in the order browse offers them. */
export const DIRECTORY_CATEGORIES = [
  ...PLUGIN_CATEGORIES,
  "ai",
  "commerce",
  "content",
  "web",
] as const;
export type DirectoryCategory = (typeof DIRECTORY_CATEGORIES)[number];

/** Directory sources' own category words, as ours. */
const SOURCE_CATEGORIES: Record<string, DirectoryCategory> = {
  analytics: "data",
  backend: "code",
  cloud: "ops",
  collaboration: "productivity",
  crm: "sales",
  customer_relation: "sales",
  developer_tools: "code",
  ecommerce: "commerce",
  education: "content",
  email: "communication",
  enterprise: "productivity",
  entertainment: "content",
  financial: "finance",
  forms: "productivity",
  hosting: "ops",
  iot: "data",
  location: "web",
  machine_learning: "ai",
  marketing: "marketing",
  media: "content",
  messaging: "communication",
  monitoring: "ops",
  open_data: "data",
  payment: "finance",
  project_management: "productivity",
  search: "web",
  security: "ops",
  social: "marketing",
  storage: "data",
  support: "communication",
  telecom: "communication",
  text: "ai",
  time_management: "productivity",
  tools: "code",
  transport: "web",
};

/** Whole words that say what an app is for when its sources give no category. */
const CATEGORY_WORDS: Record<DirectoryCategory, string> = {
  productivity:
    "calendar notes task tasks todo project docs document documents pdf spreadsheet workflow automation scheduling notion drive files",
  communication:
    "email mail inbox chat message messages messaging sms slack discord telegram whatsapp meeting meetings phone voice",
  sales: "crm sales leads lead prospect prospects pipeline deals outreach salesforce hubspot",
  marketing: "marketing seo ads advertising campaign campaigns newsletter social influencer brand",
  finance:
    "finance financial payment payments invoice invoices accounting bank banking crypto stock stocks trading tax billing expense expenses wallet blockchain",
  people: "hr recruiting hiring payroll employee employees talent resume jobs candidates",
  design: "design figma image images photo photos icon icons illustration fonts canva ui",
  code: "github gitlab git code coding developer developers devops deploy deployment npm repository sdk programming test tests testing refactor refactoring debug debugging python java kotlin javascript typescript react rust golang dotnet frontend backend bash shell",
  data: "database sql postgres mysql mongodb analytics warehouse dataset datasets data statistics csv etl bigquery snowflake",
  ops: "security monitoring observability incident incidents alerts logs uptime infrastructure cloud containers vulnerability compliance dns hosting terraform",
  ai: "llm llms gpt inference embedding embeddings vector rag chatbot prompt prompts",
  commerce:
    "ecommerce shop shopping store stores shopify products orders inventory retail marketplace prices",
  content:
    "video videos music audio podcast podcasts news blog media youtube books movies games entertainment education learning writing copywriting",
  web: "search scraping scraper crawl crawler browser website websites maps weather travel flights hotels location geocoding",
};

const MAX_CATEGORIES = 2;

let wordCategories: Map<string, DirectoryCategory[]> | undefined;

function categoriesOfWord(word: string): DirectoryCategory[] {
  if (!wordCategories) {
    wordCategories = new Map();
    for (const category of DIRECTORY_CATEGORIES) {
      for (const each of CATEGORY_WORDS[category].split(" ")) {
        wordCategories.set(each, [...(wordCategories.get(each) ?? []), category]);
      }
    }
  }
  return wordCategories.get(word) ?? [];
}

export function isDirectoryCategory(value: string): value is DirectoryCategory {
  return (DIRECTORY_CATEGORIES as readonly string[]).includes(value);
}

/**
 * Our categories for an app: what its sources say, else the two the words of its name and
 * description point at most, else none.
 */
export function directoryCategories(
  sourceCategories: readonly string[],
  text: string,
): DirectoryCategory[] {
  const mapped = new Set<DirectoryCategory>();
  for (const name of sourceCategories) {
    const key = name
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_");
    const category = SOURCE_CATEGORIES[key] ?? (isDirectoryCategory(key) ? key : undefined);
    if (category) mapped.add(category);
  }
  if (mapped.size) return [...mapped].slice(0, MAX_CATEGORIES);
  const hits = new Map<DirectoryCategory, number>();
  for (const word of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    for (const category of categoriesOfWord(word)) {
      hits.set(category, (hits.get(category) ?? 0) + 1);
    }
  }
  return [...hits]
    .sort(
      ([a, left], [b, right]) =>
        right - left || DIRECTORY_CATEGORIES.indexOf(a) - DIRECTORY_CATEGORIES.indexOf(b),
    )
    .slice(0, MAX_CATEGORIES)
    .map(([category]) => category);
}
