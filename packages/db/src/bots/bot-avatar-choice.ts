import { randomInt } from "node:crypto";
import { DEFAULT_BOT_AVATAR_COLOR } from "@ploomi/core";

/** A uniform number in [0, 1). */
export type Random = () => number;

const RANDOM_RANGE = 2 ** 32;
const cryptoRandom: Random = () => randomInt(RANDOM_RANGE) / RANDOM_RANGE;

/** Cuid-shaped: "c", eight base-36 time digits, then sixteen random base-36 digits. */
function cuidShapedId(random: Random, now: number): string {
  let suffix = "";
  for (let index = 0; index < 16; index++) suffix += Math.floor(random() * 36).toString(36);
  return `c${now.toString(36).padStart(8, "0").slice(-8)}${suffix}`;
}

/**
 * The id and colour of a new bot. A reserved preview id is kept, so the bot is the one its
 * creator saw; a bot created without a colour wears Ploomi violet.
 */
export function chooseBotAvatar(
  color: string | undefined,
  {
    random = cryptoRandom,
    now = Date.now(),
    id,
  }: { random?: Random; now?: number; id?: string } = {},
): { id: string; color: string } {
  return { id: id ?? cuidShapedId(random, now), color: color ?? DEFAULT_BOT_AVATAR_COLOR };
}
