import { ASSISTANT_EXPORT_PATHS } from "@ploomi/contracts";
import { describe, expect, it } from "vitest";
import type { GrokBot } from "./index.js";
import {
  ASSISTANT_EXPORT_FORMATS,
  ASSISTANT_EXPORT_PROMPTS,
  agentImportUncheckedByDefault,
  GrokBotExportError,
  grokBotExportJson,
  parseAgentImport,
  parseGrokBotExport,
} from "./index.js";

/** What an assistant writes back for its export prompt: fake data, in a chat reply. */
function reply(format: string, bot: object) {
  return `Here is everything I could read.\n\n\`\`\`json\n${JSON.stringify(
    { format, version: 1, bots: [bot] },
    null,
    2,
  )}\n\`\`\`\n\nI could not read my voice settings.`;
}

const willow = {
  export_id: "willow-1",
  name: "Willow",
  description: "Plans my week",
  instructions: "Be warm and brief. Suggest one next step.",
  memories: ["Training for a 10k in May."],
  user_facts: ["Name: Robin", "Time zone: Europe/Lisbon"],
  routines: [
    {
      name: "Sunday plan",
      instruction: "Draft next week's plan from my calendar.",
      trigger: "schedule",
      schedule_cron: "0 18 * * 0",
      timezone: "Europe/Lisbon",
    },
    { name: "Gym nudge", instruction: "Nudge me when I skip the gym.", trigger: "other" },
  ],
  apps: [{ name: "Calendar" }],
};

function planOf(source: keyof typeof ASSISTANT_EXPORT_PATHS, bot: GrokBot) {
  const plan = parseAgentImport([
    { path: ASSISTANT_EXPORT_PATHS[source], content: grokBotExportJson(bot) },
  ]);
  if ("error" in plan) throw new Error(plan.error);
  return plan;
}

describe("an export prompt's reply", () => {
  it.each([
    ["meta_muse", ASSISTANT_EXPORT_FORMATS.meta_muse],
    ["openai_dots", ASSISTANT_EXPORT_FORMATS.openai_dots],
  ] as const)("imports %s as that assistant's bot", (source, format) => {
    const [bot, ...rest] = parseGrokBotExport(reply(format, willow), format);
    expect(rest).toEqual([]);
    const plan = planOf(source, bot!);
    expect(plan.source).toBe(source);
    expect(plan.suggestedName).toBe("Willow");
    expect(plan.instructions.map((item) => item.content)).toEqual([`${willow.instructions}\n`]);
    expect(plan.memory.map((item) => item.path)).toEqual(["MEMORY.md", "USER.md"]);
    // A routine with no trigger here goes to the new bot's chat; the scheduled one is the server's.
    expect(plan.leftovers.map((item) => item.title)).toEqual(["Gym nudge"]);
  });

  it("asks each assistant for its own format", () => {
    for (const [source, format] of Object.entries(ASSISTANT_EXPORT_FORMATS)) {
      expect(ASSISTANT_EXPORT_PROMPTS[source as keyof typeof ASSISTANT_EXPORT_FORMATS]).toContain(
        `"format": "${format}"`,
      );
    }
  });

  it("refuses another assistant's export, and reads one written without a format", () => {
    const muse = ASSISTANT_EXPORT_FORMATS.meta_muse;
    expect(() =>
      parseGrokBotExport(reply(ASSISTANT_EXPORT_FORMATS.openai_dots, willow), muse),
    ).toThrow(GrokBotExportError);
    const bare = JSON.stringify({ bots: [willow] });
    expect(parseGrokBotExport(bare, muse).map((bot) => bot.name)).toEqual(["Willow"]);
  });

  it("says when a reply is cut off or holds no export", () => {
    const code = (text: string) => {
      try {
        parseGrokBotExport(text, ASSISTANT_EXPORT_FORMATS.openai_dots);
      } catch (error) {
        return error instanceof GrokBotExportError ? error.code : "other";
      }
      return null;
    };
    expect(code('```json\n{"format": "openai-dots-export", "bots": [{"name": "Willow"')).toBe(
      "cut_off",
    );
    expect(code("Sorry, I can't share my setup.")).toBe("not_export");
    expect(code('{"format": "openai-dots-export", "version": 2, "bots": [{"name": "W"}]}')).toBe(
      "newer_version",
    );
  });
});

describe("a custom GPT's configuration", () => {
  const gpt = {
    name: "Recipe Coach",
    instructions: "Suggest recipes from what is in the fridge.",
    knowledge_files: ["pantry.pdf", "allergies.docx"],
    conversation_starters: ["What can I cook tonight?"],
    capabilities: ["Web Search"],
    actions: [{ name: "Grocery API" }],
  };

  it("lists what does not come over, and keeps actions as apps to connect again", () => {
    const format = ASSISTANT_EXPORT_FORMATS.chatgpt;
    const [bot] = parseGrokBotExport(reply(format, gpt), format);
    expect(bot!.apps.map((app) => app.name)).toEqual(["Grocery API"]);
    const plan = planOf("chatgpt", bot!);
    expect(plan.source).toBe("chatgpt");
    expect(plan.skipped).toEqual([
      { path: "knowledge: pantry.pdf", reason: "upload_again" },
      { path: "knowledge: allergies.docx", reason: "upload_again" },
      { path: "capabilities: Web Search", reason: "builtin" },
      { path: "starters: What can I cook tonight?", reason: "unsupported" },
    ]);
  });
});

describe("documents from a data export", () => {
  const bot: GrokBot = {
    name: "Novel",
    title: "",
    description: "",
    instructions: "Edit for pace.",
    memories: [],
    userFacts: [],
    skills: [],
    routines: [],
    apps: [],
    documents: [
      { kind: "knowledge", title: "Outline.md", date: "", content: "# Act one\n" },
      { kind: "knowledge", title: "Big.txt", date: "", content: "x".repeat(100_001) },
      { kind: "chat", title: "Chapter 3 notes", date: "2026-11-02", content: "# Chapter 3\n" },
    ],
    leftOut: [{ kind: "history", name: "12" }],
  };

  it("become memory, with chats left unticked and the rest named in the report", () => {
    const plan = planOf("claude", bot);
    expect(plan.memory.map((item) => [item.path, item.title])).toEqual([
      ["knowledge/outline-md.md", "Outline.md"],
      ["chats/2026-11-02-chapter-3-notes.md", "Chapter 3 notes"],
    ]);
    expect(agentImportUncheckedByDefault(plan)).toEqual([
      "memory:chats/2026-11-02-chapter-3-notes.md",
    ]);
    expect(plan.skipped).toEqual([
      { path: "knowledge: Big.txt", reason: "upload_again" },
      { path: "history", reason: "not_copied" },
    ]);
  });
});
