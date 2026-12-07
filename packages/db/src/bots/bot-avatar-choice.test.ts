import { BOT_COLOR_LIST } from "@ploomi/contracts";
import { describe, expect, it } from "vitest";
import { chooseBotAvatar } from "./bot-avatar-choice.js";

describe("chooseBotAvatar", () => {
  it("gives a bot created without a colour Ploomi violet and a fresh cuid-shaped id", () => {
    const chosen = chooseBotAvatar(undefined, { random: () => 0.5, now: 0 });
    expect(chosen.color).toBe(BOT_COLOR_LIST.find((color) => color.id === "ploomi")!.hex);
    expect(chosen.id).toMatch(/^c[0-9a-z]{24}$/);
  });

  it("keeps the preview id and the colour its creator picked", () => {
    const id = "c0123456789abcdef01234567";
    expect(chooseBotAvatar("#123456", { id })).toEqual({ id, color: "#123456" });
  });
});
