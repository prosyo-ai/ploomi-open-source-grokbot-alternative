import { isRecord } from "../primitives/records.js";
import type { DataExportChat, DataExportFiles, Json } from "./data-export.js";
import {
  chatDocuments,
  exportedBot,
  isEmptyBot,
  knowledgeDocuments,
  list,
  oneLine,
  paragraphs,
  readExportJson,
  text,
  timeOf,
} from "./data-export.js";
import type { GrokBot } from "./grok-bot.js";
import { GrokBotExportError } from "./grok-bot.js";

/** A Claude message's text, with the names of the files attached to it. */
function messageText(message: Json): string {
  const parts = list(message.content).flatMap((part) =>
    isRecord(part) && part.type === "text" && typeof part.text === "string" ? [part.text] : [],
  );
  const said = (parts.length ? parts.join("\n") : text(message.text)).trim();
  const attached = [...list(message.attachments), ...list(message.files)]
    .flatMap((file) =>
      isRecord(file) && text(file.file_name) ? [oneLine(text(file.file_name))] : [],
    )
    .join(", ");
  return attached ? `${said}${said ? "\n" : ""}(Attached: ${attached})` : said;
}

function chat(conversation: Json): DataExportChat {
  return {
    title: oneLine(text(conversation.name)),
    ...timeOf(conversation.updated_at, conversation.created_at),
    turns: list(conversation.chat_messages).flatMap((message): DataExportChat["turns"] => {
      if (!isRecord(message)) return [];
      const from =
        message.sender === "human" ? "user" : message.sender === "assistant" ? "assistant" : null;
      const said = from ? messageText(message) : "";
      return from && said ? [{ from, text: said }] : [];
    }),
  };
}

/** The account's memory summary, and each project's, by project id. */
function claudeMemory(value: unknown): { account: string[]; projects: Map<string, string[]> } {
  const account: string[] = [];
  const projects = new Map<string, string[]>();
  for (const record of Array.isArray(value) ? value : [value]) {
    if (typeof record === "string") account.push(...paragraphs(record));
    if (!isRecord(record)) continue;
    account.push(...paragraphs(text(record.conversations_memory)));
    if (!isRecord(record.project_memories)) continue;
    for (const [id, summary] of Object.entries(record.project_memories)) {
      projects.set(id, [...(projects.get(id) ?? []), ...paragraphs(text(summary))]);
    }
  }
  return { account, projects };
}

/**
 * Each Claude Project as a bot, with its instructions, its files' text and its memory; the
 * account's memory and the chats outside a project make one more bot, named Claude. Chats a
 * project holds go with it when the export says which project that is.
 */
export function readClaudeDataExport(files: DataExportFiles): GrokBot[] {
  const conversations = readExportJson(files, "conversations.json");
  const projects = readExportJson(files, "projects.json");
  if (!Array.isArray(conversations) && !Array.isArray(projects)) {
    throw new GrokBotExportError("not_export");
  }
  const memory = claudeMemory(readExportJson(files, "memories.json"));
  // The sample project every account starts with is not the user's.
  const owned = list(projects).filter(
    (project): project is Json => isRecord(project) && project.is_starter_project !== true,
  );
  const ids = new Set(owned.map((project) => text(project.uuid)).filter(Boolean));
  const chats = new Map<string, DataExportChat[]>();
  for (const conversation of list(conversations)) {
    if (!isRecord(conversation)) continue;
    const project =
      text(conversation.project_uuid) ||
      text(isRecord(conversation.project) ? conversation.project.uuid : "");
    const key = ids.has(project) ? project : "";
    chats.set(key, [...(chats.get(key) ?? []), chat(conversation)]);
  }
  const account = chatDocuments(chats.get("") ?? [], "Claude");
  const bots = [
    exportedBot({
      exportId: "claude",
      name: "Claude",
      memories: memory.account,
      documents: account.documents,
      leftOut: account.leftOut,
    }),
    ...owned.map((project, index) => {
      const id = text(project.uuid);
      const knowledge = knowledgeDocuments(
        list(project.docs).flatMap((doc) =>
          isRecord(doc)
            ? [
                {
                  title: oneLine(text(doc.filename)),
                  content: typeof doc.content === "string" ? doc.content : "",
                },
              ]
            : [],
        ),
      );
      const history = chatDocuments(
        chats.get(id) ?? [],
        "Claude",
        100 - knowledge.documents.length,
      );
      return exportedBot({
        exportId: `claude-project:${id || index + 1}`,
        name: oneLine(text(project.name)) || `Project ${index + 1}`,
        description: oneLine(text(project.description)),
        instructions: text(project.prompt_template),
        memories: memory.projects.get(id) ?? [],
        documents: [...knowledge.documents, ...history.documents],
        leftOut: [...knowledge.leftOut, ...history.leftOut],
      });
    }),
  ].filter((bot) => !isEmptyBot(bot));
  if (bots.length === 0) throw new GrokBotExportError("not_export");
  return bots;
}
