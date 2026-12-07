import type { BotAvatarSet, BotColorDef } from "@ploomi/contracts";
import {
  BOT_COLOR_LIST,
  BOT_COLORS,
  parseBotAvatarValue,
  resolveBotAvatarSet,
} from "@ploomi/contracts";
import type { LogoAvatarActivity } from "@ploomi/core";
import { DEFAULT_BOT_AVATAR_COLOR, isRunWorking, resolvePersonaColorDef } from "@ploomi/core";
import type { ComponentProps } from "react";
import { memo, useMemo } from "react";
import { useBotAvatarActivity } from "./bot-avatar-activity.js";
import { cn } from "./lib/utils.js";
import { LogoAvatar } from "./logo-avatar.js";
import "./styles.css";

export type { BotColorDef };
export { BOT_COLOR_LIST, BOT_COLORS, DEFAULT_BOT_AVATAR_COLOR, resolvePersonaColorDef };

const AVATAR_HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * The plain colour an avatar value draws in. A photo is replaced by the default colour, and a
 * retired Avatar Studio shape keeps only its colour.
 */
export function defaultBotAvatarValue(rawColor: string): string {
  const parsed = parseBotAvatarValue(rawColor);
  const color = parsed.kind === "shape" ? parsed.color : rawColor;
  return parsed.kind !== "image" && AVATAR_HEX.test(color) ? color : DEFAULT_BOT_AVATAR_COLOR;
}

export interface BotAvatarProps {
  color: string;
  /** The bot's stored set; missing and retired values draw Ploo. */
  avatarSet?: BotAvatarSet | null;
  activity?: LogoAvatarActivity;
  size?: number;
  status?: string;
  identity?: string;
  className?: string;
}

export const BotAvatar = memo(function BotAvatar({
  color,
  avatarSet,
  activity,
  size = 36,
  status,
  identity = "",
  className,
}: BotAvatarProps) {
  const isWorking = isRunWorking(status);
  // Older rows and fixtures can lack a colour; they draw in their identity's colour.
  const parsed = useMemo(() => parseBotAvatarValue(color || ""), [color]);
  const shownColor = parsed.kind === "shape" || parsed.kind === "color" ? parsed.color : color;
  const effectiveId = identity || shownColor || "agent";
  const colorDef = useMemo(
    () => resolvePersonaColorDef(effectiveId, shownColor),
    [effectiveId, shownColor],
  );

  if (parsed.kind === "image") {
    return (
      <div
        className={cn("ploomi-bot-avatar relative shrink-0 select-none", className)}
        data-working={isWorking}
        style={{ width: size, height: size }}
      >
        <div className="ploomi-bot-avatar-picture relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border border-border bg-secondary">
          <img src={parsed.imageUrl} alt="" className="h-full w-full object-cover" />
        </div>
        {isWorking ? (
          <svg
            className="ploomi-bot-avatar-ring ploomi-bot-avatar-ring-working absolute pointer-events-none"
            style={{
              inset: -4,
              width: size + 8,
              height: size + 8,
            }}
            viewBox="0 0 48 48"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="24"
              cy="24"
              r="22"
              className="stroke-status-working"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeDasharray="45 80"
            />
          </svg>
        ) : null}
      </div>
    );
  }

  const Avatar = activity === undefined ? LiveLogoAvatar : LogoAvatar;
  return (
    <Avatar
      // Another bot brings new CSS loops; a fresh avatar joins them to the shared clock.
      key={effectiveId}
      mascot={resolveBotAvatarSet(avatarSet)}
      avatarValue={color ? colorDef.hex : undefined}
      identity={effectiveId}
      size={size}
      activity={activity}
      status={status}
      className={className}
    />
  );
});

/** Only live consumers subscribe to public activity updates. */
function LiveLogoAvatar({
  status,
  ...props
}: ComponentProps<typeof LogoAvatar> & { status?: string }) {
  const activity = useBotAvatarActivity(props.identity ?? "", status);
  return <LogoAvatar {...props} activity={activity} />;
}
