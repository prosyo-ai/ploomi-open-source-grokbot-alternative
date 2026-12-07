import { t } from "@lingui/core/macro";
import type { BotAvatarStyle } from "@ploomi/contracts";

/** The mascots' names, which every set picker shows. */
export function botAvatarStyleLabel(style: BotAvatarStyle): string {
  return style === "pip" ? t`Pip` : t`Ploo`;
}
