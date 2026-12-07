import { isRecord } from "../primitives/records.js";
import type { DataExportChat, DataExportFiles, Json } from "./data-export.js";
import {
  chatDocuments,
  exportedBot,
  isEmptyBot,
  list,
  oneLine,
  readExportJson,
  text,
  timeOf,
} from "./data-export.js";
import type { GrokBot } from "./grok-bot.js";
import { GrokBotExportError } from "./grok-bot.js";

/** A ChatGPT message's text parts; images, files and tool output are left out. */
function messageText(message: Json): string {
  const content = isRecord(message.content) ? message.content : {};
  if (content.content_type === "code" && typeof content.text === "string") return content.text;
  if (content.content_type !== "text" && content.content_type !== "multimodal_text") return "";
  return list(content.parts)
    .filter((part): part is string => typeof part === "string")
    .join("\n")
    .trim();
}

const role = (message: Json) => (isRecord(message.author) ? message.author.role : undefined);

/** Every message in a conversation's tree, and the branch it was left on, in order. */
function conversationMessages(conversation: Json): { all: Json[]; thread: Json[] } {
  const mapping = isRecord(conversation.mapping) ? conversation.mapping : {};
  const nodes = new Map(
    Object.entries(mapping).filter((entry): entry is [string, Json] => isRecord(entry[1])),
  );
  const messageOf = (node: Json | undefined): Json | undefined =>
    node && isRecord(node.message) ? node.message : undefined;
  const all = [...nodes.values()].flatMap((node): Json[] => {
    const message = messageOf(node);
    return message ? [message] : [];
  });
  const thread: Json[] = [];
  const seen = new Set<string>();
  let id = text(conversation.current_node);
  while (id && nodes.has(id) && !seen.has(id)) {
    seen.add(id);
    const node = nodes.get(id);
    const message = messageOf(node);
    if (message) thread.push(message);
    id = text(node?.parent);
  }
  const byTime = (left: Json, right: Json) =>
    timeOf(left.create_time).time - timeOf(right.create_time).time;
  return { all, thread: thread.length ? thread.reverse() : [...all].sort(byTime) };
}

/** Custom instructions are stored as a preamble ChatGPT writes, with the user's text fenced. */
function customInstruction(value: unknown): string {
  const raw = text(value);
  const fenced = /```([\s\S]*?)```\s*$/.exec(raw);
  return (fenced ? fenced[1]! : raw).trim();
}

/**
 * The account's ChatGPT as one bot: its custom instructions, the memories it saved during
 * chats, and its recent chats as notes. A memory deleted in ChatGPT afterwards still shows,
 * so every one is reviewed before anything is created.
 */
export function readChatGptDataExport(files: DataExportFiles): GrokBot[] {
  const conversations = readExportJson(files, "conversations.json");
  if (!Array.isArray(conversations)) throw new GrokBotExportError("not_export");
  const memories: { time: number; text: string }[] = [];
  let context = { time: Number.NEGATIVE_INFINITY, profile: "", instructions: "" };
  const chats: DataExportChat[] = [];
  for (const conversation of conversations) {
    if (!isRecord(conversation)) continue;
    const { all, thread } = conversationMessages(conversation);
    for (const message of all) {
      const content = isRecord(message.content) ? message.content : {};
      const { time } = timeOf(message.create_time, conversation.update_time);
      if (content.content_type === "user_editable_context" && time >= context.time) {
        context = {
          time,
          profile: customInstruction(content.user_profile),
          instructions: customInstruction(content.user_instructions),
        };
      } else if (role(message) === "assistant" && message.recipient === "bio") {
        const saved = messageText(message);
        if (saved) memories.push({ time, text: saved });
      }
    }
    if (conversation.is_archived === true) continue;
    const turns = thread.flatMap((message): DataExportChat["turns"] => {
      const from = role(message);
      const metadata = isRecord(message.metadata) ? message.metadata : {};
      const shown =
        (from === "user" || from === "assistant") &&
        (message.recipient === undefined || message.recipient === "all") &&
        metadata.is_visually_hidden_from_conversation !== true;
      const said = shown ? messageText(message) : "";
      return said ? [{ from: from as "user" | "assistant", text: said }] : [];
    });
    chats.push({
      title: oneLine(text(conversation.title)),
      ...timeOf(conversation.update_time, conversation.create_time),
      turns,
    });
  }
  const history = chatDocuments(chats, "ChatGPT");
  const bot = exportedBot({
    exportId: "chatgpt",
    name: "ChatGPT",
    instructions: context.instructions,
    userFacts: context.profile ? [context.profile] : [],
    memories: memories.sort((left, right) => left.time - right.time).map((item) => item.text),
    documents: history.documents,
    leftOut: history.leftOut,
  });
  if (isEmptyBot(bot)) throw new GrokBotExportError("not_export");
  return [bot];
}
