import { AGENT_IMPORT_MAX_FILE_LENGTH } from "@ploomi/contracts";
import { AGENT_IMPORT_ARCHIVE_LIMITS } from "./archive.js";
import type { GrokBot, GrokBotDocument, GrokBotLeftOut } from "./grok-bot.js";

/**
 * An assistant's data export, read on the device: its `.zip`, or the files in it chosen one by
 * one. Only the JSON files a reader names are read; the account's profile file never is.
 */
export type DataExportFiles = { paths: readonly string[]; read: (path: string) => string };

/** A data export holds every chat the account had, so it can be far larger than a backup. */
export const DATA_EXPORT_ARCHIVE_LIMITS = {
  ...AGENT_IMPORT_ARCHIVE_LIMITS,
  archiveBytes: 1024 * 1024 * 1024,
  fileBytes: 256 * 1024 * 1024,
  readBytes: 320 * 1024 * 1024,
} as const;

/** Recent chats offered as memory notes; older ones are named in the import report. */
const CHAT_LIMIT = 20;
const CHAT_NOTE_MAX_LENGTH = 4_000;
const TURN_MAX_LENGTH = 1_000;
/** Documents a bot's export may hold, chats included. */
const DOCUMENT_LIMIT = 100;
/** Knowledge text per bot, well under what one sent export may hold once escaped. */
const KNOWLEDGE_BUDGET = 400_000;

export type Json = Record<string, unknown>;

export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
export const oneLine = (value: string): string => value.replace(/\s+/g, " ").trim();

/** The shallowest file with this name in the export, ignoring case. */
function find(files: DataExportFiles, name: string): string | undefined {
  return files.paths
    .filter(
      (path) =>
        (path.split("/").at(-1) ?? "").toLowerCase() === name && !path.includes("__MACOSX/"),
    )
    .sort((left, right) => left.split("/").length - right.split("/").length)[0];
}

/** The named file's JSON; undefined when absent, null when it cannot be parsed. */
export function readExportJson(files: DataExportFiles, name: string): unknown {
  const path = find(files, name);
  if (path === undefined) return undefined;
  const source = files.read(path).replace(/^\uFEFF/, "");
  try {
    return JSON.parse(source) as unknown;
  } catch {
    return null;
  }
}

/** A time stamp in seconds or ISO text, as milliseconds and as `YYYY-MM-DD`. */
export function timeOf(...values: unknown[]): { time: number; date: string } {
  for (const value of values) {
    const time =
      typeof value === "number" && Number.isFinite(value)
        ? value * 1000
        : typeof value === "string"
          ? Date.parse(value)
          : Number.NaN;
    if (Number.isFinite(time) && Math.abs(time) < 8.64e15) {
      return { time, date: new Date(time).toISOString().slice(0, 10) };
    }
  }
  return { time: 0, date: "" };
}

/** Paragraphs of a memory summary, each one entry. */
export function paragraphs(value: string): string[] {
  return value
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export type DataExportChat = {
  title: string;
  time: number;
  date: string;
  turns: { from: "user" | "assistant"; text: string }[];
};

function cut(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

/** A chat as a note: its title, date and opening turns, each cut short. */
function chatNote(chat: DataExportChat, assistant: string): string {
  const head = `# ${chat.title}\n\n${chat.date ? `${chat.date}\n\n` : ""}`;
  let note = head;
  for (const turn of chat.turns) {
    const speaker = turn.from === "user" ? "User" : assistant;
    const part = `${speaker}: ${cut(turn.text, TURN_MAX_LENGTH)}\n\n`;
    if (note.length + part.length > CHAT_NOTE_MAX_LENGTH) {
      note += note === head ? cut(part, CHAT_NOTE_MAX_LENGTH - head.length) : "…\n";
      break;
    }
    note += part;
  }
  return `${note.trimEnd()}\n`;
}

/** The newest chats as notes; older ones and any beyond `room` are named as history. */
export function chatDocuments(
  chats: readonly DataExportChat[],
  assistant: string,
  room = CHAT_LIMIT,
): { documents: GrokBotDocument[]; leftOut: GrokBotLeftOut[] } {
  const usable = chats
    .filter((chat) => chat.turns.length > 0)
    .sort((left, right) => right.time - left.time);
  const kept = usable.slice(0, Math.min(CHAT_LIMIT, room));
  const older = usable.length - kept.length;
  return {
    documents: kept.map((chat) => ({
      kind: "chat",
      title: chat.title || "Chat",
      date: chat.date,
      content: chatNote({ ...chat, title: chat.title || "Chat" }, assistant),
    })),
    leftOut: older > 0 ? [{ kind: "history", name: String(older) }] : [],
  };
}

/** Files with their text, in order, while they fit; the others are uploaded again. */
export function knowledgeDocuments(files: readonly { title: string; content: string }[]): {
  documents: GrokBotDocument[];
  leftOut: GrokBotLeftOut[];
} {
  const documents: GrokBotDocument[] = [];
  const leftOut: GrokBotLeftOut[] = [];
  let budget = KNOWLEDGE_BUDGET;
  for (const file of files) {
    const fits =
      file.content.trim() &&
      file.content.length <= Math.min(AGENT_IMPORT_MAX_FILE_LENGTH, budget) &&
      documents.length < DOCUMENT_LIMIT - CHAT_LIMIT;
    if (fits) {
      budget -= file.content.length;
      documents.push({ kind: "knowledge", title: file.title, date: "", content: file.content });
    } else if (file.title) {
      leftOut.push({ kind: "knowledge_file", name: file.title });
    }
  }
  return { documents, leftOut };
}

/** A bot read from a data export; anything empty is left out of what it shows. */
export function exportedBot(bot: Pick<GrokBot, "name"> & Partial<GrokBot>): GrokBot {
  return {
    exportId: bot.exportId,
    name: bot.name,
    title: "",
    description: bot.description ?? "",
    instructions: bot.instructions ?? "",
    memories: bot.memories ?? [],
    userFacts: bot.userFacts ?? [],
    skills: [],
    routines: [],
    apps: [],
    ...(bot.documents?.length ? { documents: bot.documents } : {}),
    ...(bot.leftOut?.length ? { leftOut: bot.leftOut } : {}),
  };
}

export function isEmptyBot(bot: GrokBot): boolean {
  return (
    !bot.instructions &&
    !bot.memories.length &&
    !bot.userFacts.length &&
    !bot.documents?.length &&
    !bot.leftOut?.length
  );
}
