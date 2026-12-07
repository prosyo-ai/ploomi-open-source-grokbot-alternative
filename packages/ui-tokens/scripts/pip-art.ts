import { BRAND } from "./ploo-art.ts";

/*
 * Pip, Ploomi's second mascot: a small round robot with a dark face screen, glowing capsule
 * eyes and a coral antenna light. Original artwork by the Ploomi project, also released
 * under the MIT license. The animated avatar draws the same character from
 * packages/core/src/avatars/pip-avatar-art.ts.
 */

/** Body colours the brand kit renders; any bot colour works in the product. */
export const PIP_COLORS: Record<string, string> = {
  default: BRAND.violet,
  white: "#F4F2FA",
  mint: "#00C972",
  sky: "#2A92FE",
};

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function hex(channels: number[]): string {
  return `#${channels
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

const shade = (color: string, factor: number) => hex(rgb(color).map((v) => v * factor));
const tint = (color: string, amount: number) => hex(rgb(color).map((v) => v + (255 - v) * amount));

function defs(color: string) {
  return `
<defs>
  <radialGradient id="pip-body" cx="34%" cy="26%" r="82%">
    <stop offset="0" stop-color="${tint(color, 0.38)}"/>
    <stop offset="0.38" stop-color="${color}"/>
    <stop offset="0.86" stop-color="${shade(color, 0.72)}"/>
    <stop offset="1" stop-color="${shade(color, 0.55)}"/>
  </radialGradient>
  <linearGradient id="pip-shade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0.55" stop-color="#140A40" stop-opacity="0"/>
    <stop offset="1" stop-color="#140A40" stop-opacity="0.34"/>
  </linearGradient>
  <linearGradient id="pip-rim" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0.62" stop-color="${tint(color, 0.85)}" stop-opacity="0"/>
    <stop offset="1" stop-color="${tint(color, 0.85)}" stop-opacity="0.8"/>
  </linearGradient>
  <linearGradient id="pip-visor" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#2B2641"/>
    <stop offset="1" stop-color="#0D0B17"/>
  </linearGradient>
  <radialGradient id="pip-ear" cx="40%" cy="35%" r="75%">
    <stop offset="0" stop-color="${tint(color, 0.3)}"/>
    <stop offset="1" stop-color="${shade(color, 0.7)}"/>
  </radialGradient>
  <linearGradient id="pip-stalk" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="${shade(color, 0.5)}"/>
    <stop offset="0.5" stop-color="${shade(color, 0.8)}"/>
    <stop offset="1" stop-color="${shade(color, 0.45)}"/>
  </linearGradient>
  <radialGradient id="pip-bulb" cx="36%" cy="30%" r="75%">
    <stop offset="0" stop-color="${BRAND.peach}"/>
    <stop offset="0.5" stop-color="${BRAND.coral}"/>
    <stop offset="1" stop-color="${BRAND.coralDeep}"/>
  </radialGradient>
  <radialGradient id="pip-ground" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="#000" stop-opacity="0.55"/>
    <stop offset="1" stop-color="#000" stop-opacity="0"/>
  </radialGradient>
  <filter id="pip-soft" x="-50%" y="-50%" width="200%" height="200%">
    <feGaussianBlur stdDeviation="14"/>
  </filter>
  <filter id="pip-glow" x="-80%" y="-80%" width="260%" height="260%">
    <feGaussianBlur stdDeviation="22"/>
  </filter>
  <filter id="pip-softer" x="-50%" y="-50%" width="200%" height="200%">
    <feGaussianBlur stdDeviation="26"/>
  </filter>
  <clipPath id="pip-clip"><ellipse cx="512" cy="584" rx="340" ry="320"/></clipPath>
  <clipPath id="pip-screen"><rect x="272" y="424" width="480" height="336" rx="150"/></clipPath>
</defs>`;
}

const ground = `<ellipse cx="512" cy="914" rx="268" ry="36" fill="url(#pip-ground)"/>`;

const antenna = `
<g>
  <circle cx="512" cy="150" r="112" fill="${BRAND.coral}" opacity="0.32" filter="url(#pip-glow)"/>
  <rect x="497" y="160" width="30" height="150" rx="15" fill="url(#pip-stalk)"/>
  <circle cx="512" cy="150" r="52" fill="url(#pip-bulb)"/>
  <circle cx="494" cy="132" r="15" fill="#FFFFFF" opacity="0.8"/>
</g>`;

function body() {
  return `
<g>
  <ellipse cx="512" cy="584" rx="340" ry="320" fill="url(#pip-body)"/>
  <g clip-path="url(#pip-clip)">
    <rect x="160" y="250" width="704" height="680" fill="url(#pip-shade)"/>
    <ellipse cx="512" cy="584" rx="340" ry="320" fill="none" stroke="url(#pip-rim)" stroke-width="24"/>
    <ellipse cx="372" cy="380" rx="128" ry="62" transform="rotate(-28 372 380)" fill="#FFFFFF" opacity="0.3" filter="url(#pip-soft)"/>
    <ellipse cx="338" cy="356" rx="36" ry="18" transform="rotate(-28 338 356)" fill="#FFFFFF" opacity="0.7" filter="url(#pip-soft)"/>
  </g>
</g>`;
}

function ears(color: string) {
  const ear = (rimX: number, faceX: number) => `
  <ellipse cx="${rimX}" cy="600" rx="46" ry="102" fill="${shade(color, 0.62)}"/>
  <ellipse cx="${faceX}" cy="600" rx="28" ry="74" fill="url(#pip-ear)"/>`;
  return `<g>${ear(178, 160)}${ear(846, 864)}</g>`;
}

function face(color: string) {
  const glow = tint(color, 0.55);
  const eye = (cx: number) => `
    <rect x="${cx - 70}" y="${578 - 92}" width="140" height="184" rx="70" fill="${glow}" opacity="0.45" filter="url(#pip-soft)"/>
    <rect x="${cx - 42}" y="${578 - 58}" width="84" height="116" rx="42" fill="${glow}"/>
    <rect x="${cx - 26}" y="${578 - 42}" width="30" height="50" rx="15" fill="#FFFFFF" opacity="0.6"/>`;
  return `
<g>
  <rect x="250" y="402" width="524" height="380" rx="172" fill="${shade(color, 0.42)}" opacity="0.7"/>
  <rect x="272" y="424" width="480" height="336" rx="150" fill="url(#pip-visor)"/>
  <g clip-path="url(#pip-screen)">
    <path d="M318 488 C370 446 470 436 560 444" fill="none" stroke="#FFFFFF" stroke-width="18" stroke-linecap="round" opacity="0.2"/>
    <ellipse cx="350" cy="690" rx="40" ry="18" fill="${BRAND.coral}" opacity="0.55" filter="url(#pip-soft)"/>
    <ellipse cx="674" cy="690" rx="40" ry="18" fill="${BRAND.coral}" opacity="0.55" filter="url(#pip-soft)"/>
    ${eye(430)}
    ${eye(594)}
  </g>
</g>`;
}

/** Pip at 1024×1024. `background` is "none", "ink" (app icon) or "mist". */
export function pipSvg({
  variant = "default",
  background = "none",
  radius = 0,
}: {
  variant?: string;
  background?: "none" | "ink" | "mist";
  radius?: number;
} = {}) {
  const color = PIP_COLORS[variant];
  if (!color) throw new Error(`Unknown Pip variant: ${variant}`);
  const bg =
    background === "none"
      ? ""
      : `<rect width="1024" height="1024" rx="${radius}" fill="${background === "ink" ? BRAND.ink : BRAND.mist}"/>`;
  const glow =
    background === "ink"
      ? `<ellipse cx="512" cy="580" rx="380" ry="360" fill="${color}" opacity="0.2" filter="url(#pip-softer)"/>`
      : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${defs(color)}${bg}${glow}${ground}${antenna}${body()}${ears(color)}${face(color)}</svg>`;
}
