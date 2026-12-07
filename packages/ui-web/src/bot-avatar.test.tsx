import { WAITING_ON_USER_RUN_STATUSES, WORKING_RUN_STATUSES } from "@ploomi/core";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  BOT_COLORS,
  BotAvatar,
  DEFAULT_BOT_AVATAR_COLOR,
  defaultBotAvatarValue,
  resolvePersonaColorDef,
} from "./bot-avatar.js";

const mascot = (html: string) => html.match(/data-mascot="([^"]+)"/)?.[1];

describe("BotAvatar", () => {
  it.each([...WORKING_RUN_STATUSES])("marks run status %s as working", (status) => {
    const html = renderToString(<BotAvatar color="#3B82F6" status={status} />);
    expect(html).toContain("<svg");
    expect(html).toContain('data-working="true"');
  });

  it("keeps working attribute false when idle", () => {
    const html = renderToString(<BotAvatar color="#F59E0B" status="idle" />);
    expect(html).toContain('data-working="false"');
  });

  it("draws Pip for a Pip bot and Ploo for every other set, the retired Original included", () => {
    const draw = (avatarSet?: "ploomi" | "pip" | "organic") =>
      mascot(renderToString(<BotAvatar color="#3B82F6" identity="maya" avatarSet={avatarSet} />));
    expect(draw("pip")).toBe("pip");
    expect(draw("ploomi")).toBe("ploomi");
    expect(draw("organic")).toBe("ploomi");
    expect(draw()).toBe("ploomi");
  });

  it("draws a retired Avatar Studio shape as the mascot in the shape's colour", () => {
    const html = renderToString(<BotAvatar color="#00C972::shape_3" identity="maya" />);
    expect(mascot(html)).toBe("ploomi");
    expect(html).toContain('data-color="#00C972"');
  });

  it("resolves explicit colors", () => {
    expect(resolvePersonaColorDef("bot", "#10B981").hex).toBe("#00C972");
    expect(resolvePersonaColorDef("bot", "#fff").hex).toBe("#fff");
    expect(BOT_COLORS.length).toBeGreaterThan(0);
  });

  it("falls back to the identity palette for invalid custom hex", () => {
    expect(resolvePersonaColorDef("bot", "#zzzzzz")).toEqual(resolvePersonaColorDef("bot"));
    expect(resolvePersonaColorDef("bot", "#ggg")).toEqual(resolvePersonaColorDef("bot"));
  });

  it("renders uploaded images without the mascot", () => {
    const html = renderToString(
      <BotAvatar color="data:image/png;base64,abc" identity="maya" size={32} avatarSet="pip" />,
    );
    expect(html).toContain("<img");
    expect(html).not.toContain("<path");
    expect(html).not.toContain("ploomi-logo-avatar");
  });

  it("keeps a working photo ring outside the clipped image and uses the status token", () => {
    const html = renderToString(
      <BotAvatar color="data:image/png;base64,abc" identity="maya" size={32} status="running" />,
    );
    expect(html).toContain('class="ploomi-bot-avatar relative shrink-0 select-none"');
    expect(html).toContain("ploomi-bot-avatar-picture");
    expect(html).toContain("ploomi-bot-avatar-ring-working");
    expect(html).toContain("stroke-status-working");
    expect(html).toContain('data-working="true"');
    expect(html.indexOf("ploomi-bot-avatar-picture")).toBeLessThan(
      html.indexOf("ploomi-bot-avatar-ring"),
    );
  });

  it("keeps the ring off while a bot waits on the user", () => {
    for (const status of WAITING_ON_USER_RUN_STATUSES) {
      const html = renderToString(
        <BotAvatar color="data:image/png;base64,abc" identity="maya" size={32} status={status} />,
      );
      expect(html).toContain('data-working="false"');
      expect(html).not.toContain("ploomi-bot-avatar-ring");
    }
  });

  it("keeps idle photo avatars ring-free", () => {
    const html = renderToString(
      <BotAvatar color="data:image/png;base64,abc" identity="maya" size={32} status="idle" />,
    );
    expect(html).toContain("ploomi-bot-avatar-picture");
    expect(html).toContain('data-working="false"');
    expect(html).not.toContain("ploomi-bot-avatar-ring");
  });

  it("does not treat arbitrary http(s) color values as remote images", () => {
    const html = renderToString(
      <BotAvatar color="https://evil.example/track.png" identity="maya" size={32} />,
    );
    expect(html).not.toContain("<img");
    expect(html).not.toContain("evil.example");
  });

  it("resets to a plain colour: a shape keeps its colour, anything else takes the default", () => {
    expect(defaultBotAvatarValue("#EAB308::shape_1")).toBe("#EAB308");
    expect(defaultBotAvatarValue("#abc::shape_2")).toBe("#abc");
    expect(defaultBotAvatarValue("#fff")).toBe("#fff");
    expect(defaultBotAvatarValue("data:image/png;base64,abc")).toBe(DEFAULT_BOT_AVATAR_COLOR);
    expect(defaultBotAvatarValue("#zzzzzz::shape_1")).toBe(DEFAULT_BOT_AVATAR_COLOR);
    expect(defaultBotAvatarValue("")).toBe(DEFAULT_BOT_AVATAR_COLOR);
  });
});
