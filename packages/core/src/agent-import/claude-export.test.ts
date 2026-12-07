import { describe, expect, it } from "vitest";
import type { DataExportFiles } from "./index.js";
import { GrokBotExportError, readAssistantDataExport } from "./index.js";

/** A Claude data export's files, by path inside its .zip: fake data only. */
function exportOf(files: Record<string, unknown>): DataExportFiles {
  const texts = new Map(
    Object.entries(files).map(([path, value]) => [path, JSON.stringify(value)]),
  );
  return { paths: [...texts.keys()], read: (path) => texts.get(path)! };
}

const novel = {
  uuid: "project-novel",
  name: "Novel",
  description: "Editing my\nfirst novel",
  is_starter_project: false,
  prompt_template: "You are my editor. Keep my voice.",
  docs: [
    { filename: "outline.md", content: "# Outline\nAct one." },
    { filename: "draft.txt", content: "x".repeat(100_001) },
  ],
};
const starter = {
  uuid: "project-starter",
  name: "How to use Claude",
  is_starter_project: true,
  prompt_template: "Sample",
};

const chat = (name: string, project: string | null, updatedAt: string) => ({
  uuid: `chat-${name}`,
  name,
  updated_at: updatedAt,
  ...(project ? { project_uuid: project } : {}),
  chat_messages: [
    {
      sender: "human",
      text: "",
      content: [{ type: "text", text: `About ${name}` }],
      attachments: [{ file_name: "notes.pdf", extracted_content: "never copied" }],
    },
    { sender: "assistant", text: `Reply on ${name}` },
  ],
});

describe("a Claude data export", () => {
  const files = exportOf({
    "export/projects.json": [starter, novel],
    "export/conversations.json": [
      chat("Pacing", "project-novel", "2026-11-01T09:00:00Z"),
      chat("Taxes", null, "2026-10-01T09:00:00Z"),
    ],
    "export/memories.json": [
      {
        conversations_memory: "**Work**\n\nRobin teaches maths.",
        project_memories: { "project-novel": "The novel is set in Porto." },
      },
    ],
    "export/users.json": [{ email_address: "robin@example.test" }],
  });

  it("makes each project a bot, and the account's memory and other chats one more", () => {
    const bots = readAssistantDataExport("claude", files);
    expect(bots.map((bot) => bot.name)).toEqual(["Claude", "Novel"]);
    const [account, project] = bots;
    expect(account).toMatchObject({ memories: ["**Work**", "Robin teaches maths."] });
    expect(account!.documents!.map((doc) => doc.title)).toEqual(["Taxes"]);
    expect(project).toMatchObject({
      description: "Editing my first novel",
      instructions: "You are my editor. Keep my voice.",
      memories: ["The novel is set in Porto."],
    });
    expect(project!.documents!.map((doc) => [doc.kind, doc.title])).toEqual([
      ["knowledge", "outline.md"],
      ["chat", "Pacing"],
    ]);
    expect(project!.documents![1]!.content).toContain("User: About Pacing\n(Attached: notes.pdf)");
    expect(JSON.stringify(bots)).not.toContain("never copied");
    expect(JSON.stringify(bots)).not.toContain("robin@example.test");
  });

  it("names a file too long to bring as one to upload again", () => {
    const [, project] = readAssistantDataExport("claude", files);
    expect(project!.leftOut).toEqual([{ kind: "knowledge_file", name: "draft.txt" }]);
  });

  it.each([
    ["neither conversations nor projects", exportOf({ "users.json": [] })],
    ["only the sample project", exportOf({ "projects.json": [starter] })],
    ["files that are not lists", exportOf({ "projects.json": { name: "x" } })],
  ])("is refused with %s", (_, chosen) => {
    expect(() => readAssistantDataExport("claude", chosen)).toThrow(GrokBotExportError);
  });
});
