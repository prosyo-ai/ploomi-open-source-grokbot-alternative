import type { BotAvatarStyle } from "@ploomi/contracts";
import {
  LOGO_AVATAR_EYES,
  LOGO_BODY_PATH,
  LOGO_PLUME_COLOR,
  LOGO_PLUME_PATH,
  logoAvatarEyeInk,
  logoAvatarPaint,
} from "./logo-avatar-art.js";
import {
  PIP_ANTENNA,
  PIP_AVATAR_EYES,
  PIP_BEZEL_PATH,
  PIP_BODY_PATH,
  PIP_EARS,
  PIP_VISOR_COLORS,
  PIP_VISOR_PATH,
} from "./pip-avatar-art.js";

export type MascotStillShape =
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill: string }
  | { kind: "rect"; x: number; y: number; width: number; height: number; rx: number; fill: string }
  | { kind: "circle"; cx: number; cy: number; r: number; fill: string }
  | { kind: "path"; d: string; fill: string };

/**
 * A mascot at rest as flat shapes, for pictures that cannot move or shade: notification
 * portraits and the group header's seats. Shapes are in the mascot's body coordinates, so they
 * sit on the 100-unit plate translated down by LOGO_AVATAR_BODY_Y; the first `outline` shapes
 * make its silhouette.
 */
export function mascotStill(
  style: BotAvatarStyle,
  color: string,
  page: { background: string; foreground: string },
): { shapes: MascotStillShape[]; outline: number } {
  if (style === "pip") {
    const paint = logoAvatarPaint(color);
    const { stalk, bulb } = PIP_ANTENNA;
    const { width, height, leftCx, rightCx, cy } = PIP_AVATAR_EYES;
    return {
      shapes: [
        { kind: "rect", ...stalk, fill: paint.deep },
        { kind: "circle", ...bulb, fill: PIP_ANTENNA.color },
        { kind: "path", d: PIP_BODY_PATH, fill: color },
        ...PIP_EARS.map((ear) => ({ kind: "ellipse" as const, ...ear.rim, fill: paint.shadow })),
        { kind: "path", d: PIP_BEZEL_PATH, fill: paint.deep },
        { kind: "path", d: PIP_VISOR_PATH, fill: PIP_VISOR_COLORS.bottom },
        ...[leftCx, rightCx].map((cx) => ({
          kind: "rect" as const,
          x: cx - width / 2,
          y: cy - height / 2,
          width,
          height,
          rx: width / 2,
          fill: paint.glow,
        })),
      ],
      outline: 5,
    };
  }
  const { width, height, leftCx, rightCx, cy } = LOGO_AVATAR_EYES;
  const ink = logoAvatarEyeInk(color, page);
  return {
    shapes: [
      { kind: "path", d: LOGO_PLUME_PATH, fill: LOGO_PLUME_COLOR },
      { kind: "path", d: LOGO_BODY_PATH, fill: color },
      ...[leftCx, rightCx].map((cx) => ({
        kind: "ellipse" as const,
        cx,
        cy,
        rx: width / 2,
        ry: height / 2,
        fill: ink,
      })),
    ],
    outline: 2,
  };
}
