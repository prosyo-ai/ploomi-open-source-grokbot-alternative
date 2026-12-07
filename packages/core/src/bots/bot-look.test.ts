import { BOT_COLOR_LIST } from "@ploomi/contracts";
import { describe, expect, it } from "vitest";
import { DEFAULT_BOT_AVATAR_COLOR } from "../avatars/bot-avatar-colors.js";
import { botLookState, newBotLook, newBotLookInput } from "./bot-look.js";

describe("newBotLook", () => {
  it("starts every new bot in Ploomi violet with a reserved id", () => {
    const look = newBotLook();
    expect(look.id).toMatch(/^c[a-z0-9]{24}$/);
    expect(look.color).toBe(BOT_COLOR_LIST.find((color) => color.id === "ploomi")!.hex);
  });

  it("keeps the preview's id and colour through creation, dropping a retired shape", () => {
    const look = { id: "c".padEnd(25, "a"), color: "#2A92FE" };
    expect(newBotLookInput(look)).toEqual({ color: look.color, id: look.id });
    expect(newBotLookInput({ ...look, color: "#2A92FE::shape_2" })).toEqual({
      color: look.color,
      id: look.id,
    });
  });
});

describe("botLookState", () => {
  it("selects a color saved as its earlier value, or kept by a retired shape", () => {
    expect(botLookState("#8B5CF6").color).toBe("#A97EFE");
    expect(botLookState("#00C972::shape_3")).toEqual({ photo: false, color: "#00C972" });
  });

  it("replaces a photo with the default color", () => {
    expect(botLookState("data:image/webp;base64,AAAA")).toEqual({
      photo: true,
      color: DEFAULT_BOT_AVATAR_COLOR,
    });
  });
});
