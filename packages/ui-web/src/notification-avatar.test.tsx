import { notificationAvatarSource } from "@ploomi/core";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { BotAvatar } from "./bot-avatar.js";

type Attributes = Record<string, string>;

function tags(svg: string, name: string): Attributes[] {
  return Array.from(svg.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "g")), (tag) =>
    Object.fromEntries(
      Array.from(tag[1]!.matchAll(/([\w-]+)="([^"]*)"/g), (attribute) => [
        attribute[1]!,
        attribute[2]!,
      ]),
    ),
  );
}

it.each<[string, { color: string; avatarSet?: "ploomi" | "pip" | "organic" }]>([
  ["Ploo", { color: "#14b8a6", avatarSet: "ploomi" }],
  ["retired Original set as Ploo", { color: "#14b8a6", avatarSet: "organic" }],
  ["retired studio shape as Ploo", { color: "#8B5CF6::shape_3" }],
  ["Pip", { color: "#14b8a6", avatarSet: "pip" }],
])("draws the %s notification portrait from the chat avatar's geometry", (_, avatar) => {
  const bot = { id: "agent-1", ...avatar };
  const source = notificationAvatarSource(bot);
  const portrait = decodeURIComponent(source.slice(source.indexOf(",") + 1));
  const chat = renderToString(
    <BotAvatar color={bot.color} identity={bot.id} avatarSet={bot.avatarSet} activity="idle" />,
  );

  const [svg] = tags(portrait, "svg");
  expect(tags(chat, "svg")).toContainEqual(expect.objectContaining({ viewBox: svg!.viewBox }));
  const chatPaths = tags(chat, "path").map((path) => path.d);
  for (const path of tags(portrait, "path")) expect(chatPaths).toContain(path.d);
  const color = chat.match(/data-color="([^"]+)"/)?.[1];
  expect(tags(portrait, "path").map((path) => path.fill)).toContain(color);
  for (const transform of tags(portrait, "g").flatMap((group) => group.transform ?? [])) {
    expect(chat).toContain(`transform="${transform}"`);
  }
  const shapes = (html: string) =>
    ["rect", "ellipse", "circle"].flatMap((name) =>
      tags(html, name).map(({ fill: _fill, ...geometry }) => geometry),
    );
  const chatShapes = shapes(chat);
  for (const shape of shapes(portrait)) expect(chatShapes).toContainEqual(shape);
});
