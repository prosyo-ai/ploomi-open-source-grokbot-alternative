import { readFileSync } from "node:fs";
import { BOT_COLOR_LIST } from "@ploomi/contracts";
import type { LogoAvatarActivity } from "@ploomi/core";
import {
  contrastRatio,
  LOGO_AVATAR_MOTION_TRACKS,
  PIP_AVATAR_REST,
  seededLogoAvatarColor,
} from "@ploomi/core";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BotAvatar } from "./bot-avatar.js";
import { LogoAvatar } from "./logo-avatar.js";

describe("logo-derived avatar prototype", () => {
  it("uses the shared identity colour during SSR when no saved choice is supplied", () => {
    for (const identity of ["seed-bot-1", "seed-bot-2"]) {
      const expected = seededLogoAvatarColor(identity);
      expect(renderToString(<LogoAvatar identity={identity} />)).toContain(
        `data-color="${expected}"`,
      );
      expect(
        renderToString(<BotAvatar color="" identity={identity} avatarSet="ploomi" />),
      ).toContain(`data-color="${expected}"`);
    }
  });
  it("renders the eye-free brand body with vector eyes and an accessible name", () => {
    const html = renderToString(<LogoAvatar activity="reading" label="Inbox is reading" />);
    expect(html).toContain('data-vector-body="true"');
    expect(html).not.toContain("<image");
    expect(html).not.toContain("<filter");
    // The two light windows contain vector gradients only, never an image or baked eyes.
    expect([...html.matchAll(/<mask\b/g)]).toHaveLength(2);
    expect(html).toContain("mask-type:luminance");
    expect(html).not.toContain("orange-bot.png");
    expect(html).toContain("logo-avatar-gaze");
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Inbox is reading"');
  });

  it("gives repeated avatars unique local mask and gradient references", () => {
    const html = renderToString(
      <>
        <LogoAvatar />
        <LogoAvatar />
      </>,
    );
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(4);
  });

  it.each([16, 20])("keeps %spx avatars still", (size) => {
    const html = renderToString(<LogoAvatar activity="writing" size={size} />);
    expect(html).toContain('data-motion="false"');
    expect(html).toContain('aria-hidden="true"');
  });

  it("leaves an uploaded avatar intact", () => {
    const html = renderToString(<BotAvatar color="data:image/png;base64,abc" avatarSet="ploomi" />);
    expect(html).toContain('src="data:image/png;base64,abc"');
    expect(html).not.toContain("bot-avatar-body.png");
  });

  it("does not load arbitrary avatar URLs", () => {
    const html = renderToString(<LogoAvatar avatarValue="https://example.test/track.png" />);
    expect(html).not.toContain("example.test");
    expect(html).toContain('data-vector-body="true"');
    expect(html).not.toContain("<image");
  });

  it("retains a supplied body colour and uses light eyes on a dark body", () => {
    const html = renderToString(<LogoAvatar identity="dark-bot" avatarValue="#101014" />);
    expect(html).toContain('data-color="#101014"');
    const eyeInk = html.match(
      /<linearGradient[^>]*id="logo-eye[^>]*>[\s\S]*?stop-color="([^"]+)"/,
    )?.[1];
    expect(eyeInk).toBeDefined();
    expect(contrastRatio("#101014", eyeInk!)).toBeGreaterThanOrEqual(3);
    expect(html).toContain("radialGradient");
    expect(html).not.toContain("feColorMatrix");
  });

  it.each(BOT_COLOR_LIST)("keeps $name eyes legible", ({ hex }) => {
    const html = renderToString(<LogoAvatar identity="contrast-sample" avatarValue={hex} />);
    const eyeInk = html.match(
      /<linearGradient[^>]*id="logo-eye[^>]*>[\s\S]*?stop-color="([^"]+)"/,
    )?.[1];
    expect(eyeInk).toBeDefined();
    expect(contrastRatio(hex, eyeInk!)).toBeGreaterThanOrEqual(3);
  });
});

describe("Pip", () => {
  it("draws a vector robot whose eyes glow on its face screen", () => {
    const html = renderToString(<LogoAvatar mascot="pip" avatarValue="#2A92FE" size={64} />);
    expect(html).toContain('data-mascot="pip"');
    expect(html).toContain("pip-avatar-antenna");
    expect(html).toContain("pip-avatar-light");
    expect(html).toMatch(/clip-path="url\(#pip-screen-[^"]+\)"/);
    expect(html).not.toContain("<image");
    expect(html).not.toContain("<filter");
    expect(html).not.toContain('id="logo-eye-');
  });

  it("gives repeated Pips unique local references", () => {
    const html = renderToString(
      <>
        <LogoAvatar mascot="pip" />
        <LogoAvatar mascot="pip" />
      </>,
    );
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  // The CSS loops are what web shows; native samples the tracks, so the two must agree.
  it("animates its antenna light on web exactly as the shared tracks do", () => {
    const css = readFileSync(new URL("./logo-avatar.css", import.meta.url), "utf8");
    const keyframes = (name: string, property: "opacity" | "transform") => {
      const body = css.split(`@keyframes ${name} {`)[1]?.split("\n}")[0] ?? "";
      const stops: [number, number][] = [];
      for (const [, offsets, value] of body.matchAll(/((?:\s*[\d.]+%,?)+)\s*\{\s*([^}]*)\}/g)) {
        const number =
          property === "opacity"
            ? Number(value!.match(/opacity:\s*([\d.]+)/)?.[1])
            : Number(value!.match(/rotate\((?:calc\()?(-?[\d.]+)deg/)?.[1]);
        for (const offset of offsets!.match(/[\d.]+(?=%)/g)!)
          stops.push([Number(offset) / 100, number]);
      }
      return stops.sort((a, b) => a[0] - b[0]);
    };
    const tracks = LOGO_AVATAR_MOTION_TRACKS;
    expect(keyframes("pip-avatar-working-light", "opacity")).toEqual(tracks.workingLight);
    expect(keyframes("pip-avatar-reading-light", "opacity")).toEqual(tracks.readingLight);
    expect(keyframes("pip-avatar-writing-light", "opacity")).toEqual(tracks.writingLight);
    expect(keyframes("pip-avatar-thinking-light", "opacity")).toEqual(tracks.thinkingLight);
    expect(keyframes("pip-avatar-thinking-lean", "transform")).toEqual(tracks.thinkingLean);
    expect(keyframes("pip-avatar-computer-light", "opacity")).toEqual(tracks.computerLight);
    expect(keyframes("pip-avatar-waiting-light", "opacity")).toEqual(tracks.waitingLight);
    for (const [activity, rest] of Object.entries(PIP_AVATAR_REST) as [
      LogoAvatarActivity,
      { light: number },
    ][]) {
      const rule =
        activity === "idle"
          ? css.match(/\n\.pip-avatar-light \{\s*opacity: ([\d.]+)/)
          : css
              .split(`[data-activity="${activity}"]) .pip-avatar-light {`)[1]
              ?.match(/^\s*opacity: ([\d.]+)/);
      expect(Number(rule?.[1]), activity).toBe(rest.light);
    }
  });
});
