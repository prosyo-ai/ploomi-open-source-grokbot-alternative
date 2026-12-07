import { botEyeColor } from "@ploomi/ui-tokens";
import type { AvatarEyes } from "./avatar-shape.js";
import { contrastRatio } from "./bot-avatar-colors.js";

export const LOGO_AVATAR_VIEWBOX = "0 0 100 100";

/** The body (and the eyes on it) sits this far down its plate. */
export const LOGO_AVATAR_BODY_Y = 9;

/** Oval eyes, in the body's own coordinates. */
export const LOGO_AVATAR_EYES: AvatarEyes = {
  width: 9.4,
  height: 13.6,
  leftCx: 40.5,
  rightCx: 59.5,
  cy: 58,
};

/** Dark eyes while they read on the body, otherwise whichever page color contrasts more. */
export function logoAvatarEyeInk(
  bodyColor: string,
  page: { background: string; foreground: string },
): string {
  if (contrastRatio(bodyColor, botEyeColor) >= 3.5) return botEyeColor;
  return contrastRatio(bodyColor, page.foreground) >= contrastRatio(bodyColor, page.background)
    ? page.foreground
    : page.background;
}

/** Ploo's body in avatar coordinates, drawn from the vector source in ui-tokens/scripts/ploo-art.ts. */
export const LOGO_BODY_PATH =
  "M50 22.38C71.19 22.38 84.29 39.76 85.71 62.86C86.90 81.91 72.38 91.43 50 91.43C27.62 91.43 13.10 81.91 14.29 62.86C15.71 39.76 28.81 22.38 50 22.38Z";
export const LOGO_LEFT_HAND_PATH = "M8.5 72.9A6 8.8 0 1 0 20.5 72.9A6 8.8 0 1 0 8.5 72.9Z";
export const LOGO_RIGHT_HAND_PATH = "M79.5 72.9A6 8.8 0 1 0 91.5 72.9A6 8.8 0 1 0 79.5 72.9Z";

/** Ploo's coral plume, drawn behind the body in every bot colour. */
export const LOGO_PLUME_PATH =
  "M48.33 23.81C44.05 14.76 47.62 3.57 58.81 -1.9C65.24 -5 73.1 -5 77.38 -2.38C72.38 -0.95 68.1 2.62 65 7.38C61.19 13.33 56.43 20.48 51.67 24.05Z";
export const LOGO_PLUME_COLOR = "#FF7A59";

/** Shared vector paint palette for web SVG and react-native-svg, from one bot colour. */
export function logoAvatarPaint(hex: string) {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex;
  const rgb = [1, 3, 5].map((i) => Number.parseInt(full.slice(i, i + 2), 16));
  const channel = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, "0");
  const shade = (factor: number) => `#${rgb.map((v) => channel(v * factor)).join("")}`;
  const tint = (amount: number) => `#${rgb.map((v) => channel(v + (255 - v) * amount)).join("")}`;
  return {
    base: shade(1),
    light: shade(1.12),
    mid: shade(1),
    shadow: shade(0.8),
    edge: shade(0.96),
    deep: shade(0.55),
    flank: shade(0.58),
    contact: shade(0.42),
    rim: tint(0.9),
    /** Pip's eyes glow in this light tint of the body. */
    glow: tint(0.55),
  };
}

/** Shared, directional surface lighting for web and native SVG bodies. */
export const LOGO_AVATAR_LIGHTING = {
  body: { cx: "57%", cy: "30%", r: "76%" },
  flank: {
    gradientUnits: "userSpaceOnUse",
    cx: 0,
    cy: 0,
    r: 1,
    gradientTransform: "matrix(45 0 0 44 0 32)",
  },
  crown: {
    gradientUnits: "userSpaceOnUse",
    cx: 0,
    cy: 0,
    r: 1,
    gradientTransform: "matrix(34 0 0 33 57 23.5)",
    peak: 0.28,
    shoulder: 0.12,
  },
  leftHand: { cx: "60%", cy: "35%", r: "76%" },
  rightHand: { cx: "40%", cy: "35%", r: "76%" },
  leftContact: {
    gradientUnits: "userSpaceOnUse",
    cx: 0,
    cy: 0,
    r: 1,
    gradientTransform: "matrix(7.5 0 0 17 24.5 91)",
  },
  rightContact: {
    gradientUnits: "userSpaceOnUse",
    cx: 0,
    cy: 0,
    r: 1,
    gradientTransform: "matrix(7.5 0 0 17 75.5 91)",
  },
  rimUpper: {
    gradientUnits: "userSpaceOnUse",
    cx: 0,
    cy: 0,
    r: 1.1,
    gradientTransform: "matrix(35.3494 0 0 45.3948 50.0193 49.4219)",
  },
  rimLeftTrim: {
    gradientUnits: "userSpaceOnUse",
    cx: 0,
    cy: 0,
    r: 1,
    gradientTransform: "matrix(8.4 0 0 10.5 36 19)",
  },
  rimLeft: {
    gradientUnits: "userSpaceOnUse",
    cx: 0,
    cy: 0,
    r: 1.1,
    gradientTransform: "matrix(66.2501 0 0 63.0879 -50 30.676)",
  },
  rimRight: {
    gradientUnits: "userSpaceOnUse",
    cx: 0,
    cy: 0,
    r: 1.1,
    gradientTransform: "matrix(66.2472 0 0 63.3467 150 30.5562)",
  },
  handLight: { leftPeak: 0.15, rightPeak: 0.24, radius: "62%" },
} as const;
