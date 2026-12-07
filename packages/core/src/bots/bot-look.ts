import { parseBotAvatarValue } from "@ploomi/contracts";
import { DEFAULT_BOT_AVATAR_COLOR, resolvePersonaColorDef } from "../avatars/bot-avatar-colors.js";
import { newClientId } from "../primitives/client-id.js";

/** The look a bot being created starts with, before anyone picks. */
export interface NewBotLook {
  /** Reserved bot id; the mascot's motion is drawn from it, so creation keeps it. */
  id: string;
  color: string;
}

export function newBotLook(): NewBotLook {
  return {
    id: `c${newClientId().replaceAll("-", "").slice(0, 24)}`,
    color: DEFAULT_BOT_AVATAR_COLOR,
  };
}

/** What `bots/create` needs so the new bot looks like its preview. */
export function newBotLookInput(look: NewBotLook): { color: string; id: string } {
  return { color: botLookState(look.color).color, id: look.id };
}

/** What a look picker shows as chosen for a stored avatar value. */
export interface BotLookState {
  photo: boolean;
  /**
   * The palette colour; a bot saved with a colour's earlier, deeper value still selects it, and
   * a retired Avatar Studio shape selects its colour.
   */
  color: string;
}

export function botLookState(value: string): BotLookState {
  const parsed = parseBotAvatarValue(value);
  const stored =
    parsed.kind === "color" || parsed.kind === "shape" ? parsed.color : DEFAULT_BOT_AVATAR_COLOR;
  return {
    photo: parsed.kind === "image",
    color: resolvePersonaColorDef("preview", stored).hex,
  };
}
