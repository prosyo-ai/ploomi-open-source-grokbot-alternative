import { GROK_BOT_EXPORT_MAX_LENGTH } from "@ploomi/contracts";
import type { DataExportFiles, GrokBot, PromptExportSource } from "@ploomi/core";
import {
  AGENT_IMPORT_ARCHIVE_LIMITS,
  AgentImportArchiveError,
  ASSISTANT_EXPORT_FORMATS,
  DATA_EXPORT_ARCHIVE_LIMITS,
  GROK_BOT_REPLY_MAX_LENGTH,
  GrokBotExportError,
  openAgentImportArchive,
  parseGrokBotExport,
  readAssistantDataExport,
} from "@ploomi/core";

/** Where an assistant's own export comes from: a reply to its prompt, or its data export. */
export type AssistantFileSource = PromptExportSource | "claude";

/** The files a data export is read from; any one of them marks a chosen file as one. */
const DATA_EXPORT_FILES = new Set(["conversations.json", "projects.json", "memories.json"]);

const baseName = (path: string) => (path.split("/").at(-1) ?? "").toLowerCase();
const hasDataExport = (source: AssistantFileSource): source is "chatgpt" | "claude" =>
  source === "chatgpt" || source === "claude";

/** What chosen files may add up to before any is read. */
export function assistantFilesMaxBytes(source: AssistantFileSource): number {
  return hasDataExport(source)
    ? DATA_EXPORT_ARCHIVE_LIMITS.archiveBytes
    : GROK_BOT_REPLY_MAX_LENGTH * 4;
}

/**
 * The assistants in chosen files: replies to the export prompt (alone, or as `.json` files in
 * a `.zip`), and for an assistant with a data export, that export's `.zip` or the files in it.
 * Replies are returned apart, so split parts across files can be joined.
 */
export async function readAssistantFiles(
  files: readonly File[],
  source: AssistantFileSource,
): Promise<{ replies: GrokBot[]; exported: GrokBot[] }> {
  const replies: GrokBot[] = [];
  const exported: GrokBot[] = [];
  const loose: File[] = [];
  for (const file of files) {
    if (!file.name.toLowerCase().endsWith(".zip")) {
      if (hasDataExport(source) && DATA_EXPORT_FILES.has(baseName(file.name))) loose.push(file);
      else replies.push(...parseReply(await file.text(), source));
      continue;
    }
    const archive = openAgentImportArchive(
      new Uint8Array(await file.arrayBuffer()),
      hasDataExport(source)
        ? DATA_EXPORT_ARCHIVE_LIMITS
        : {
            ...AGENT_IMPORT_ARCHIVE_LIMITS,
            // A character can take four bytes, so the archive's byte limits follow the export's.
            fileBytes: GROK_BOT_EXPORT_MAX_LENGTH * 4,
            readBytes: GROK_BOT_REPLY_MAX_LENGTH * 4,
          },
    );
    if (
      hasDataExport(source) &&
      archive.paths.some((path) => DATA_EXPORT_FILES.has(baseName(path)))
    ) {
      exported.push(...readAssistantDataExport(source, archive));
    } else {
      replies.push(...zippedReplies(archive, source));
    }
  }
  if (loose.length && hasDataExport(source)) {
    if (loose.some((file) => file.size > DATA_EXPORT_ARCHIVE_LIMITS.fileBytes)) {
      throw new AgentImportArchiveError("too_large");
    }
    const texts = new Map(
      await Promise.all(loose.map(async (file) => [file.name, await file.text()] as const)),
    );
    const chosen: DataExportFiles = { paths: [...texts.keys()], read: (path) => texts.get(path)! };
    exported.push(...readAssistantDataExport(source, chosen));
  }
  if (replies.length === 0 && exported.length === 0) throw new GrokBotExportError("not_export");
  return { replies, exported };
}

function parseReply(text: string, source: AssistantFileSource): GrokBot[] {
  if (source === "claude") throw new GrokBotExportError("not_export");
  return parseGrokBotExport(text, ASSISTANT_EXPORT_FORMATS[source]);
}

/** Each export in a `.zip` of them; another JSON file in it is skipped. */
function zippedReplies(
  archive: ReturnType<typeof openAgentImportArchive>,
  source: AssistantFileSource,
): GrokBot[] {
  return archive.paths
    .filter((path) => {
      const name = path.split("/").at(-1) ?? "";
      return (
        name.toLowerCase().endsWith(".json") && !name.startsWith(".") && !path.includes("__MACOSX/")
      );
    })
    .flatMap((path) => {
      try {
        return parseReply(archive.read(path), source);
      } catch (err) {
        if (err instanceof GrokBotExportError && err.code === "not_export") return [];
        throw err;
      }
    });
}
