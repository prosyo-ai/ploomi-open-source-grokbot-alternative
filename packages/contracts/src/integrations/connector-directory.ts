import * as z from "zod";

/** Entries one directory page holds when the client does not ask for another size. */
export const CONNECTOR_DIRECTORY_PAGE_SIZE = 24;
/** How far into one search a client may page. */
export const CONNECTOR_DIRECTORY_MAX_OFFSET = 10_000;

const listedBy = {
  /** The directory that lists this way of connecting. */
  sourceId: z.string(),
  /** Offered by a provider this server's operator set up, rather than a public directory. */
  verified: z.boolean(),
};

/** One way to connect a directory entry. */
export const ConnectorDirectoryMethodSchema = z.discriminatedUnion("kind", [
  /** Signing in through a managed app provider; connects like any catalog app. */
  z.object({ kind: z.literal("managed"), connectorId: z.string(), slug: z.string(), ...listedBy }),
  /** A remote MCP server, added through the usual MCP source form. */
  z.object({
    kind: z.literal("mcp"),
    url: z.string(),
    auth: z.enum(["none", "bearer", "header", "oauth"]).nullable(),
    headerName: z.string().nullable(),
    ...listedBy,
  }),
  /** An OpenAPI description, added through the usual OpenAPI source form. */
  z.object({ kind: z.literal("openapi"), url: z.string(), ...listedBy }),
]);
export type ConnectorDirectoryMethod = z.infer<typeof ConnectorDirectoryMethodSchema>;

/** One app or tool, merged from every directory that lists it. */
export const ConnectorDirectoryEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  website: z.string().nullable(),
  /** A small PNG the server fetched and keeps, as a data URL, so clients never reach the logo's host. */
  logo: z.string().nullable(),
  categories: z.array(z.string()),
  methods: z.array(ConnectorDirectoryMethodSchema),
});
export type ConnectorDirectoryEntry = z.infer<typeof ConnectorDirectoryEntrySchema>;

/** A directory the entries come from, named for attribution. */
export const ConnectorDirectorySourceSchema = z.object({
  id: z.string(),
  label: z.string(),
  url: z.string().nullable(),
  syncedAt: z.string().nullable(),
});
export type ConnectorDirectorySource = z.infer<typeof ConnectorDirectorySourceSchema>;

export const ConnectorDirectorySearchInputSchema = z.object({
  query: z.string().trim().max(200).default(""),
  category: z.string().trim().min(1).max(40).optional(),
  /** Entries to skip: the `nextCursor` of the page before. */
  cursor: z.number().int().min(0).max(CONNECTOR_DIRECTORY_MAX_OFFSET).default(0),
  limit: z.number().int().min(1).max(50).default(CONNECTOR_DIRECTORY_PAGE_SIZE),
});
export type ConnectorDirectorySearchInput = z.input<typeof ConnectorDirectorySearchInputSchema>;

export const ConnectorDirectoryPageSchema = z.object({
  /** Entries matching the query and category, on every page. */
  total: z.number().int().min(0),
  entries: z.array(ConnectorDirectoryEntrySchema),
  nextCursor: z.number().int().min(0).nullable(),
  /** How many entries matching the query each category holds; only on the first page. */
  categories: z.array(z.object({ id: z.string(), count: z.number().int().min(0) })),
  sources: z.array(ConnectorDirectorySourceSchema),
});
export type ConnectorDirectoryPage = z.infer<typeof ConnectorDirectoryPageSchema>;
