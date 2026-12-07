import { BotAvatarValueSchema, parseBotAvatarValue, resolveBotAvatarSet } from "@ploomi/contracts";
import { lightTokens } from "@ploomi/ui-tokens";
import { resolvePersonaColorDef } from "./bot-avatar-colors.js";
import { LOGO_AVATAR_BODY_Y, LOGO_AVATAR_VIEWBOX } from "./logo-avatar-art.js";
import type { MascotStillShape } from "./mascot-still.js";
import { mascotStill } from "./mascot-still.js";

/** A static notification portrait, with the same identity, saved photo and mascot as chat. */
export function notificationAvatarSource(bot: {
  id: string;
  color: string;
  avatarSet?: string | null;
}): string {
  const parsed = BotAvatarValueSchema.safeParse(bot.color).success
    ? parseBotAvatarValue(bot.color)
    : null;
  if (parsed?.kind === "image") return parsed.imageUrl;
  const color = resolvePersonaColorDef(
    bot.id,
    parsed && "color" in parsed ? parsed.color : bot.color,
  ).hex;
  // A push has no page behind the eyes, so they are inked as on a light page.
  const { shapes } = mascotStill(resolveBotAvatarSet(bot.avatarSet), color, lightTokens);
  const body = shapes.map(svgShape).join("");
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="${LOGO_AVATAR_VIEWBOX}"><g transform="translate(0 ${LOGO_AVATAR_BODY_Y})">${body}</g></svg>`)}`;
}

function svgShape({ kind, ...attributes }: MascotStillShape): string {
  const markup = Object.entries(attributes)
    .map(([name, value]) => `${name}="${value}"`)
    .join(" ");
  return `<${kind} ${markup}/>`;
}
