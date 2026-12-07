import { describe, expect, it, vi } from "vitest";
import { repositorySkillSource } from "./skill-repository.js";

// Shapes recorded from a public skills repository, trimmed, with fictitious content.
const SHA = "49f948faa9258a0c61caceaf225e179651397431";
const TREE = "7d1c8f0f3c3b1a1e2b6f0a9e8d7c6b5a4f3e2d1c";
const MIT = `MIT License

Copyright (c) 2026 Example Authors

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files, to deal in the Software without restriction.

The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software.`;
const APACHE = `
                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION`;
const VENDOR_TERMS =
  'Use of these skills and related files ("Materials") is governed by the Example Developer Terms.';
const skill = (name: string, body: string) =>
  `---\nname: ${name}\ndescription: Use when ${name} work comes up.\n  Keep it short.\n---\n\n${body}\n`;

const files: Record<string, string> = {
  LICENSE: MIT,
  "skills/.curated/notes/SKILL.md": skill("notes", "Follow references/guide.md for the format."),
  "skills/.curated/notes/references/guide.md": "# Guide\n\nUse headings.",
  "skills/.curated/notes/LICENSE.txt": APACHE,
  "skills/.curated/writer/SKILL.md": skill("writer", "Write plainly."),
  "skills/.curated/design/SKILL.md": skill("design", "Draw boxes."),
  "skills/.curated/design/LICENSE.TXT": VENDOR_TERMS,
  "skills/.curated/planner/SKILL.md": skill("planner", "Copy the template from assets/."),
  "skills/.system/installer/SKILL.md": skill("installer", "Install things."),
};
const blobs = [
  ...Object.entries(files).map(([path, text]) => ({ path, text, mode: "100644" })),
  { path: "skills/.curated/notes/assets/icon.png", text: "png", mode: "100644" },
  { path: "skills/.curated/planner/assets/template.png", text: "png", mode: "100644" },
  { path: "skills/.curated/linked/SKILL.md", text: "../writer/SKILL.md", mode: "120000" },
];

function reader() {
  const raw = `https://raw.githubusercontent.com/example/skills/${SHA}/`;
  const answers = new Map<string, string>([
    [
      "https://api.github.com/repos/example/skills/commits?per_page=1",
      JSON.stringify([{ sha: SHA, commit: { tree: { sha: TREE } } }]),
    ],
    [
      `https://api.github.com/repos/example/skills/git/trees/${TREE}?recursive=1`,
      JSON.stringify({
        sha: TREE,
        truncated: false,
        tree: blobs.map(({ path, text, mode }) => ({
          path,
          mode,
          type: "blob",
          size: Buffer.byteLength(text),
        })),
      }),
    ],
    ...Object.entries(files).map(([path, text]): [string, string] => [
      `${raw}${path.split("/").map(encodeURIComponent).join("/")}`,
      text,
    ]),
  ]);
  return vi.fn(async (url: string) => {
    const answer = answers.get(url);
    if (answer === undefined) throw new Error("Request failed: HTTP 404");
    return answer;
  });
}

const repository = {
  id: "example-skills",
  label: "Example Skills",
  homepage: "https://github.com/example/skills",
  repository: "https://github.com/example/skills",
  roots: ["skills/.curated"],
};

describe("repositorySkillSource", () => {
  it("lists the permissively licensed skills under its roots with the files they refer to", async () => {
    const result = await repositorySkillSource(repository, reader()).fetch(
      { revision: null },
      new AbortController().signal,
    );
    expect(result).toEqual({
      kind: "full",
      revision: `1:${SHA}:skills/.curated`,
      skills: [
        {
          path: "skills/.curated/notes",
          name: "notes",
          description: "Use when notes work comes up. Keep it short.",
          content: files["skills/.curated/notes/SKILL.md"],
          files: { "references/guide.md": "# Guide\n\nUse headings.", "LICENSE.txt": APACHE },
          license: "Apache-2.0",
          url: `https://github.com/example/skills/tree/${SHA}/skills/.curated/notes`,
        },
        {
          path: "skills/.curated/writer",
          name: "writer",
          description: "Use when writer work comes up. Keep it short.",
          content: files["skills/.curated/writer/SKILL.md"],
          files: { "LICENSE.txt": MIT },
          license: "MIT",
          url: `https://github.com/example/skills/tree/${SHA}/skills/.curated/writer`,
        },
      ],
    });
  });

  it("reads nothing more while the repository is at the revision last read", async () => {
    const read = reader();
    const source = repositorySkillSource(repository, read);

    const result = await source.fetch(
      { revision: `1:${SHA}:skills/.curated` },
      new AbortController().signal,
    );

    expect(result).toEqual({ kind: "unchanged" });
    expect(read).toHaveBeenCalledOnce();
  });
});
