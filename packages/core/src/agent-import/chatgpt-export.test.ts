import { describe, expect, it } from "vitest";
import type { DataExportFiles } from "./index.js";
import { GrokBotExportError, readAssistantDataExport } from "./index.js";

/** A ChatGPT data export's files, by name: fake data only. */
function exportOf(files: Record<string, unknown>): DataExportFiles {
  const texts = new Map(
    Object.entries(files).map(([path, value]) => [
      path,
      typeof value === "string" ? value : JSON.stringify(value),
    ]),
  );
  return { paths: [...texts.keys()], read: (path) => texts.get(path)! };
}

type Node = { id: string; parent?: string; role: string; text?: string; extra?: object };

/** A conversation tree; `current` is the branch the chat was left on. */
function conversation(title: string, time: number, nodes: Node[], current?: string) {
  return {
    title,
    create_time: time,
    update_time: time + 60,
    current_node: current ?? nodes.at(-1)?.id,
    mapping: Object.fromEntries(
      nodes.map((node) => [
        node.id,
        {
          id: node.id,
          parent: node.parent ?? null,
          children: [],
          message: {
            author: { role: node.role },
            create_time: time,
            recipient: "all",
            content: { content_type: "text", parts: [node.text ?? ""] },
            ...node.extra,
          },
        },
      ]),
    ),
  };
}

const customInstructions = (profile: string, instructions: string) => ({
  content: {
    content_type: "user_editable_context",
    user_profile: `The user provided the following information about themselves.\nUser profile:\n\`\`\`${profile}\`\`\``,
    user_instructions: `The user provided the additional info about how they would like you to respond:\n\`\`\`${instructions}\`\`\``,
  },
});

const trip = conversation(
  "Lisbon trip",
  1_790_000_000,
  [
    { id: "context", role: "system", extra: customInstructions("I teach maths.", "Be brief.") },
    { id: "ask", parent: "context", role: "user", text: "Plan three days in Lisbon." },
    { id: "first", parent: "ask", role: "assistant", text: "Day one: Alfama." },
    { id: "retry", parent: "ask", role: "assistant", text: "Day one: Belem." },
    {
      id: "saved",
      parent: "retry",
      role: "assistant",
      text: "Is planning a trip to Lisbon.",
      extra: { recipient: "bio" },
    },
    {
      id: "hidden",
      parent: "saved",
      role: "user",
      text: "secret system note",
      extra: { metadata: { is_visually_hidden_from_conversation: true } },
    },
  ],
  "hidden",
);

describe("a ChatGPT data export", () => {
  it("brings the newest custom instructions, saved memories and the branch each chat was left on", () => {
    const older = conversation("Old setup", 1_700_000_000, [
      { id: "context", role: "system", extra: customInstructions("I was a student.", "Be long.") },
    ]);
    const [bot, ...rest] = readAssistantDataExport(
      "chatgpt",
      exportOf({ "conversations.json": [trip, older], "user.json": { email: "a@example.test" } }),
    );
    expect(rest).toEqual([]);
    expect(bot).toMatchObject({
      name: "ChatGPT",
      instructions: "Be brief.",
      userFacts: ["I teach maths."],
      memories: ["Is planning a trip to Lisbon."],
    });
    expect(bot!.documents).toHaveLength(1);
    const note = bot!.documents![0]!;
    expect(note).toMatchObject({ kind: "chat", title: "Lisbon trip", date: "2026-09-21" });
    expect(note.content).toContain("Day one: Belem.");
    expect(note.content).not.toContain("Alfama");
    expect(note.content).not.toContain("secret system note");
    expect(JSON.stringify(bot)).not.toContain("a@example.test");
  });

  it("keeps the newest chats and names how many older ones stay behind", () => {
    const chats = Array.from({ length: 23 }, (_, index) =>
      conversation(`Chat ${index}`, 1_700_000_000 + index * 86_400, [
        { id: "ask", role: "user", text: `Question ${index}` },
      ]),
    );
    const archived = {
      ...conversation("Archived", 1_800_000_000, [{ id: "a", role: "user", text: "Hi" }]),
      is_archived: true,
    };
    const [bot] = readAssistantDataExport(
      "chatgpt",
      exportOf({ "conversations.json": [...chats, archived] }),
    );
    expect(bot!.documents).toHaveLength(20);
    expect(bot!.documents![0]!.title).toBe("Chat 22");
    expect(bot!.leftOut).toEqual([{ kind: "history", name: "3" }]);
  });

  it("cuts a long chat short", () => {
    const long = conversation("Essay", 1_700_000_000, [
      { id: "a", role: "user", text: "word ".repeat(3_000) },
      { id: "b", parent: "a", role: "assistant", text: "reply ".repeat(3_000) },
    ]);
    const [bot] = readAssistantDataExport("chatgpt", exportOf({ "conversations.json": [long] }));
    const { content } = bot!.documents![0]!;
    expect(content.match(/…/g)).toHaveLength(2);
    expect(content.length).toBeLessThan(2_200);
  });

  it.each([
    ["no conversations file", { "user.json": {} }],
    ["unreadable JSON", { "conversations.json": "[{" }],
    ["conversations that are not a list", { "conversations.json": { title: "x" } }],
    ["nothing in them", { "conversations.json": [{ title: "Empty", mapping: {} }] }],
  ])("is refused with %s", (_, files) => {
    expect(() => readAssistantDataExport("chatgpt", exportOf(files))).toThrow(GrokBotExportError);
  });
});
