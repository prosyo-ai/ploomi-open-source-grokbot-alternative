import type { AvatarEyes } from "./avatar-shape.js";
import { LOGO_PLUME_COLOR } from "./logo-avatar-art.js";

/*
 * Pip, Ploomi's second mascot: a small round robot with a face screen and an antenna light.
 * It sits in Ploo's 100-unit plate and body coordinates, so both mascots share the plate, the
 * task cues and every gaze, lid and blink track. Original artwork, also released under MIT.
 */

/** Glowing capsule eyes, centred where Ploo's are so the shared gaze tracks fit both. */
export const PIP_AVATAR_EYES: AvatarEyes = {
  width: 8.4,
  height: 11.6,
  leftCx: 40.5,
  rightCx: 59.5,
  cy: 58,
};

export const PIP_BODY_PATH = "M15.5 59A34.5 33 0 1 1 84.5 59A34.5 33 0 1 1 15.5 59Z";
/** The recess around the face screen. */
export const PIP_BEZEL_PATH =
  "M39.5 40.5H60.5A17 17 0 0 1 77.5 57.5V61.5A17 17 0 0 1 60.5 78.5H39.5A17 17 0 0 1 22.5 61.5V57.5A17 17 0 0 1 39.5 40.5Z";
/** The face screen. Eyes that look far away slide past its edge rather than onto the body. */
export const PIP_VISOR_PATH =
  "M39.5 42.5H60.5A15 15 0 0 1 75.5 57.5V61.5A15 15 0 0 1 60.5 76.5H39.5A15 15 0 0 1 24.5 61.5V57.5A15 15 0 0 1 39.5 42.5Z";
export const PIP_VISOR_SHINE_PATH = "M31.5 47.6Q40.5 44.9 52.5 45.3";
/** Dark glass whatever the bot's colour, so the eyes always glow. */
export const PIP_VISOR_COLORS = { top: "#2B2641", bottom: "#0D0B17" } as const;

/** Each ear cap: its shaded rim, then the lit face turned outwards. */
export const PIP_EARS = [
  { rim: { cx: 16, cy: 60, rx: 4, ry: 9 }, face: { cx: 14.6, cy: 60, rx: 2.4, ry: 6.6 } },
  { rim: { cx: 84, cy: 60, rx: 4, ry: 9 }, face: { cx: 85.4, cy: 60, rx: 2.4, ry: 6.6 } },
] as const;

export const PIP_CHEEKS = [
  { cx: 31.5, cy: 70.2, rx: 3.6, ry: 1.7 },
  { cx: 68.5, cy: 70.2, rx: 3.6, ry: 1.7 },
] as const;

/** The antenna leans about `pivot`; its coral light echoes Ploo's plume. */
export const PIP_ANTENNA = {
  pivot: { x: 50, y: 27 },
  base: { cx: 50, cy: 26.6, rx: 5.6, ry: 2.4 },
  stalk: { x: 48.9, y: 11, width: 2.2, height: 16, rx: 1.1 },
  halo: { cx: 50, cy: 9.6, r: 8.5 },
  bulb: { cx: 50, cy: 9.6, r: 4.3 },
  glint: { cx: 48.5, cy: 8.1, r: 1.2 },
  color: LOGO_PLUME_COLOR,
  peach: "#FFC2A8",
  deep: "#E2492A",
} as const;

/** Shared, directional lighting for the sphere on web and native SVG: lit from the upper right. */
export const PIP_AVATAR_LIGHTING = {
  body: { cx: "62%", cy: "26%", r: "84%" },
  flank: {
    gradientUnits: "userSpaceOnUse",
    cx: 0,
    cy: 0,
    r: 1,
    gradientTransform: "matrix(44 0 0 40 20 84)",
  },
  contact: {
    gradientUnits: "userSpaceOnUse",
    cx: 0,
    cy: 0,
    r: 1,
    gradientTransform: "matrix(30 0 0 11 50 95)",
  },
  specular: {
    gradientUnits: "userSpaceOnUse",
    cx: 0,
    cy: 0,
    r: 1,
    gradientTransform: "matrix(11.2 -5 2.8 6.2 62.5 37)",
  },
  rim: { gradientUnits: "userSpaceOnUse", x1: 34, y1: 44, x2: 82, y2: 92 },
  bulb: { cx: "38%", cy: "32%", r: "72%" },
} as const;
