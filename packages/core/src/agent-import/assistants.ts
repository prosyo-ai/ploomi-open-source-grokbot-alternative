import { GROK_BOT_EXPORT_FORMAT } from "./grok-bot.js";

/**
 * The assistants an import names, in the order they are offered, and how each comes over:
 * `prompt`, a prompt sent to it whose reply (or, with `dataExport`, its data export) is pasted
 * or chosen; `data_export`, the data export it emails, found at `dataExport` in its own menus;
 * or `folder`, the `home` folder it keeps its files in, or a backup of it.
 */
export const AGENT_IMPORT_ASSISTANTS = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    read: "prompt",
    home: null,
    dataExport: "Settings > Data controls > Export data",
  },
  {
    id: "claude",
    name: "Claude",
    read: "data_export",
    home: null,
    dataExport: "Settings > Privacy > Export data",
  },
  { id: "grok_bot", name: "Grok Bot", read: "prompt", home: null, dataExport: null },
  { id: "meta_muse", name: "Meta Muse", read: "prompt", home: null, dataExport: null },
  { id: "openai_dots", name: "OpenAI dots", read: "prompt", home: null, dataExport: null },
  { id: "hermes", name: "Hermes", read: "folder", home: "~/.hermes", dataExport: null },
  { id: "openclaw", name: "OpenClaw", read: "folder", home: "~/.openclaw", dataExport: null },
] as const;

export type AgentImportAssistant = (typeof AGENT_IMPORT_ASSISTANTS)[number];

/** The `format` each assistant's reply to its export prompt names. */
export const ASSISTANT_EXPORT_FORMATS = {
  grok_bot: GROK_BOT_EXPORT_FORMAT,
  chatgpt: "chatgpt-export",
  meta_muse: "meta-muse-export",
  openai_dots: "openai-dots-export",
} as const;
export type PromptExportSource = keyof typeof ASSISTANT_EXPORT_FORMATS;
