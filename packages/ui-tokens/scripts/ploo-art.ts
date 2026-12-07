export const BRAND = {
  violet: "#6D4AFF",
  violetLight: "#B9AAFF",
  violetDeep: "#3A1DB3",
  coral: "#FF7A59",
  peach: "#FFC2A8",
  coralDeep: "#E2492A",
  ink: "#14121F",
  mist: "#F6F4FF",
  leaf: "#3FC47A",
  leafDeep: "#1F8E52",
};

const defs = `
<defs>
  <radialGradient id="ploo-body" cx="36%" cy="30%" r="78%">
    <stop offset="0" stop-color="${BRAND.violetLight}"/>
    <stop offset="0.42" stop-color="${BRAND.violet}"/>
    <stop offset="1" stop-color="${BRAND.violetDeep}"/>
  </radialGradient>
  <linearGradient id="ploo-shade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0.5" stop-color="#140A40" stop-opacity="0"/>
    <stop offset="1" stop-color="#140A40" stop-opacity="0.38"/>
  </linearGradient>
  <linearGradient id="ploo-rim" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0.6" stop-color="#E4DCFF" stop-opacity="0"/>
    <stop offset="1" stop-color="#E4DCFF" stop-opacity="0.75"/>
  </linearGradient>
  <linearGradient id="ploo-plume" x1="0" y1="1" x2="1" y2="0">
    <stop offset="0" stop-color="${BRAND.coralDeep}"/>
    <stop offset="0.55" stop-color="${BRAND.coral}"/>
    <stop offset="1" stop-color="${BRAND.peach}"/>
  </linearGradient>
  <radialGradient id="ploo-eye" cx="40%" cy="35%" r="70%">
    <stop offset="0" stop-color="#3A3452"/>
    <stop offset="1" stop-color="#05040A"/>
  </radialGradient>
  <radialGradient id="ploo-ground" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="#000" stop-opacity="0.55"/>
    <stop offset="1" stop-color="#000" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="ploo-coral-ball" cx="35%" cy="30%" r="75%">
    <stop offset="0" stop-color="${BRAND.peach}"/>
    <stop offset="0.5" stop-color="${BRAND.coral}"/>
    <stop offset="1" stop-color="${BRAND.coralDeep}"/>
  </radialGradient>
  <radialGradient id="ploo-ink-ball" cx="35%" cy="30%" r="75%">
    <stop offset="0" stop-color="#4A4560"/>
    <stop offset="1" stop-color="#0B0A12"/>
  </radialGradient>
  <linearGradient id="ploo-leaf" x1="0" y1="1" x2="1" y2="0">
    <stop offset="0" stop-color="${BRAND.leafDeep}"/>
    <stop offset="1" stop-color="#8BE6AE"/>
  </linearGradient>
  <filter id="ploo-soft" x="-50%" y="-50%" width="200%" height="200%">
    <feGaussianBlur stdDeviation="14"/>
  </filter>
  <filter id="ploo-softer" x="-50%" y="-50%" width="200%" height="200%">
    <feGaussianBlur stdDeviation="26"/>
  </filter>
  <clipPath id="ploo-clip"><path d="${bodyPath()}"/></clipPath>
</defs>`;

function bodyPath() {
  return "M512 300 C690 300 800 446 812 640 C822 800 700 880 512 880 C324 880 202 800 212 640 C224 446 334 300 512 300 Z";
}

const ground = `<ellipse cx="512" cy="896" rx="270" ry="38" fill="url(#ploo-ground)"/>`;

const arms = `
<g>
  <ellipse cx="214" cy="724" rx="50" ry="74" transform="rotate(22 214 724)" fill="url(#ploo-body)"/>
  <ellipse cx="810" cy="724" rx="50" ry="74" transform="rotate(-22 810 724)" fill="url(#ploo-body)"/>
</g>`;

const plume = `
<g>
  <path d="M498 312 C462 236 492 142 586 96 C640 70 706 70 742 92 C700 104 664 134 638 174 C606 224 566 284 526 314 Z" fill="url(#ploo-plume)"/>
  <path d="M508 310 C536 232 598 142 736 92" fill="none" stroke="${BRAND.coralDeep}" stroke-width="7" stroke-linecap="round" opacity="0.75"/>
  <g fill="none" stroke="#FFE3D6" stroke-width="5" stroke-linecap="round" opacity="0.7">
    <path d="M546 244 C566 236 590 236 606 242"/>
    <path d="M574 196 C596 186 622 186 640 192"/>
    <path d="M610 152 C632 140 658 138 676 144"/>
    <path d="M532 262 C516 244 506 222 504 202"/>
    <path d="M560 208 C544 190 536 168 536 148"/>
  </g>
</g>`;

const body = `
<g>
  <path d="${bodyPath()}" fill="url(#ploo-body)"/>
  <g clip-path="url(#ploo-clip)">
    <rect x="180" y="280" width="660" height="620" fill="url(#ploo-shade)"/>
    <path d="${bodyPath()}" fill="none" stroke="url(#ploo-rim)" stroke-width="22"/>
    <ellipse cx="402" cy="420" rx="120" ry="64" transform="rotate(-28 402 420)" fill="#FFFFFF" opacity="0.32" filter="url(#ploo-soft)"/>
    <ellipse cx="372" cy="398" rx="34" ry="18" transform="rotate(-28 372 398)" fill="#FFFFFF" opacity="0.65" filter="url(#ploo-soft)"/>
  </g>
</g>`;

const face = `
<g>
  <ellipse cx="362" cy="694" rx="50" ry="26" fill="${BRAND.coral}" opacity="0.5" filter="url(#ploo-soft)"/>
  <ellipse cx="662" cy="694" rx="50" ry="26" fill="${BRAND.coral}" opacity="0.5" filter="url(#ploo-soft)"/>
  <ellipse cx="432" cy="600" rx="36" ry="52" fill="url(#ploo-eye)"/>
  <ellipse cx="592" cy="600" rx="36" ry="52" fill="url(#ploo-eye)"/>
  <circle cx="419" cy="576" r="13" fill="#FFFFFF"/>
  <circle cx="579" cy="576" r="13" fill="#FFFFFF"/>
  <circle cx="444" cy="628" r="6" fill="#FFFFFF" opacity="0.8"/>
  <circle cx="604" cy="628" r="6" fill="#FFFFFF" opacity="0.8"/>
</g>`;

const accessories: Record<string, { back: string; front: string }> = {
  default: { back: "", front: "" },
  sunglasses: {
    back: "",
    front: `
<g>
  <path d="M352 592 L672 592" stroke="${BRAND.ink}" stroke-width="16" stroke-linecap="round"/>
  <path d="M356 572 H500 C504 640 474 668 430 668 C384 668 358 640 356 572 Z" fill="url(#ploo-ink-ball)"/>
  <path d="M524 572 H668 C666 640 640 668 594 668 C550 668 520 640 524 572 Z" fill="url(#ploo-ink-ball)"/>
  <path d="M378 588 L418 588" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" opacity="0.55"/>
  <path d="M546 588 L586 588" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" opacity="0.55"/>
</g>`,
  },
  headphones: {
    back: "",
    front: `
<g>
  <path d="M248 600 C240 420 360 330 512 330 C664 330 784 420 776 600" fill="none" stroke="#F4F2FA" stroke-width="34" stroke-linecap="round"/>
  <path d="M248 600 C240 420 360 330 512 330 C664 330 784 420 776 600" fill="none" stroke="#C9C4DA" stroke-width="10" stroke-linecap="round" opacity="0.6"/>
  <rect x="198" y="540" width="92" height="150" rx="44" fill="#F4F2FA"/>
  <rect x="734" y="540" width="92" height="150" rx="44" fill="#F4F2FA"/>
  <rect x="246" y="560" width="40" height="110" rx="20" fill="${BRAND.coral}"/>
  <rect x="738" y="560" width="40" height="110" rx="20" fill="${BRAND.coral}"/>
</g>`,
  },
  beanie: {
    back: "",
    front: `
<g>
  <path d="M300 468 C300 352 396 290 512 290 C628 290 724 352 724 468 Z" fill="url(#ploo-coral-ball)"/>
  <rect x="282" y="440" width="460" height="72" rx="36" fill="${BRAND.coralDeep}"/>
  <g stroke="#FFD2C1" stroke-width="8" stroke-linecap="round" opacity="0.6">
    <path d="M330 452 V500"/><path d="M380 452 V500"/><path d="M430 452 V500"/><path d="M480 452 V500"/>
    <path d="M530 452 V500"/><path d="M580 452 V500"/><path d="M630 452 V500"/><path d="M680 452 V500"/>
  </g>
</g>`,
  },
  cap: {
    back: "",
    front: `
<g>
  <path d="M318 470 C318 360 404 300 512 300 C620 300 706 360 706 470 Z" fill="url(#ploo-ink-ball)"/>
  <path d="M560 452 C660 436 770 446 840 482 C800 506 700 508 600 492 Z" fill="#26223A"/>
  <path d="M318 470 H706" stroke="#2F2A46" stroke-width="16" stroke-linecap="round"/>
  <circle cx="512" cy="304" r="16" fill="${BRAND.coral}"/>
  <path d="M430 330 C470 312 520 308 560 316" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round" opacity="0.25" fill="none"/>
</g>`,
  },
  tie: {
    back: "",
    front: `
<g>
  <path d="M482 772 H542 L530 804 H494 Z" fill="${BRAND.coralDeep}"/>
  <path d="M494 804 H530 L560 900 L512 940 L464 900 Z" fill="url(#ploo-coral-ball)"/>
  <path d="M500 840 L524 832" stroke="#FFD2C1" stroke-width="6" stroke-linecap="round" opacity="0.6"/>
</g>`,
  },
  "bow-tie": {
    back: "",
    front: `
<g>
  <path d="M512 800 L420 756 C400 790 400 830 420 864 Z" fill="url(#ploo-coral-ball)"/>
  <path d="M512 800 L604 756 C624 790 624 830 604 864 Z" fill="url(#ploo-coral-ball)"/>
  <rect x="486" y="776" width="52" height="50" rx="16" fill="${BRAND.coralDeep}"/>
</g>`,
  },
  scarf: {
    back: "",
    front: `
<g>
  <path d="M236 744 C330 806 694 806 788 744 L800 810 C700 868 324 868 224 810 Z" fill="url(#ploo-coral-ball)"/>
  <path d="M600 810 L660 940 L600 950 L556 828 Z" fill="${BRAND.coralDeep}"/>
  <g stroke="#FFD2C1" stroke-width="10" stroke-linecap="round" opacity="0.55">
    <path d="M300 790 L310 832"/><path d="M380 806 L388 846"/><path d="M460 812 L464 852"/>
    <path d="M540 812 L536 852"/><path d="M620 806 L612 846"/><path d="M700 790 L690 832"/>
  </g>
</g>`,
  },
  flower: {
    back: "",
    front: `
<g transform="translate(676 430)">
  <g fill="#FFFFFF">
    <ellipse cx="0" cy="-46" rx="30" ry="42"/>
    <ellipse cx="0" cy="-46" rx="30" ry="42" transform="rotate(72)"/>
    <ellipse cx="0" cy="-46" rx="30" ry="42" transform="rotate(144)"/>
    <ellipse cx="0" cy="-46" rx="30" ry="42" transform="rotate(216)"/>
    <ellipse cx="0" cy="-46" rx="30" ry="42" transform="rotate(288)"/>
  </g>
  <circle r="30" fill="url(#ploo-coral-ball)"/>
</g>`,
  },
  sprout: {
    back: `
<g>
  <path d="M520 312 C516 260 520 230 532 206" fill="none" stroke="${BRAND.leafDeep}" stroke-width="14" stroke-linecap="round"/>
  <path d="M532 214 C500 160 430 150 392 176 C420 226 486 240 532 214 Z" fill="url(#ploo-leaf)"/>
  <path d="M534 212 C556 150 626 128 672 146 C654 204 590 228 534 212 Z" fill="url(#ploo-leaf)"/>
</g>`,
    front: "",
  },
  feet: {
    back: `
<g>
  <ellipse cx="404" cy="878" rx="84" ry="44" fill="url(#ploo-coral-ball)"/>
  <ellipse cx="620" cy="878" rx="84" ry="44" fill="url(#ploo-coral-ball)"/>
</g>`,
    front: "",
  },
};

export const PLOO_VARIANTS = Object.keys(accessories);

/** Ploo at 1024×1024. `background` is "none", "ink" (app icon) or "mist". */
export function plooSvg({
  variant = "default",
  background = "none",
  radius = 0,
}: {
  variant?: string;
  background?: "none" | "ink" | "mist";
  radius?: number;
} = {}) {
  const accessory = accessories[variant];
  if (!accessory) throw new Error(`Unknown Ploo variant: ${variant}`);
  const hidePlume = variant === "sprout" || variant === "cap" || variant === "beanie";
  const bg =
    background === "none"
      ? ""
      : `<rect width="1024" height="1024" rx="${radius}" fill="${background === "ink" ? BRAND.ink : BRAND.mist}"/>`;
  const glow =
    background === "ink"
      ? `<ellipse cx="512" cy="560" rx="380" ry="360" fill="${BRAND.violet}" opacity="0.22" filter="url(#ploo-softer)"/>`
      : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${defs}${bg}${glow}${ground}${accessory.back}${hidePlume ? "" : plume}${arms}${body}${face}${accessory.front}${variant === "beanie" || variant === "cap" ? plumeOnHat(variant) : ""}</svg>`;
}

function plumeOnHat(variant: string) {
  const dy = variant === "beanie" ? -14 : -4;
  return `<g transform="translate(0 ${dy})">${plume}</g>`;
}

/** White alpha silhouette with transparent eyes, for Android themed and notification icons. */
export function silhouetteSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
<defs><mask id="eyes"><rect width="1024" height="1024" fill="white"/>
<ellipse cx="432" cy="600" rx="36" ry="52" fill="black"/><ellipse cx="592" cy="600" rx="36" ry="52" fill="black"/></mask></defs>
<g fill="#FFFFFF" mask="url(#eyes)">
  <path d="M498 312 C462 236 492 142 586 96 C640 70 706 70 742 92 C700 104 664 134 638 174 C606 224 566 284 526 314 Z"/>
  <ellipse cx="214" cy="724" rx="50" ry="74" transform="rotate(22 214 724)"/>
  <ellipse cx="810" cy="724" rx="50" ry="74" transform="rotate(-22 810 724)"/>
  <path d="${bodyPath()}"/>
</g></svg>`;
}

/** The simplified flat mark for favicons and small sizes. */
export function markSvg({
  background = "none",
  radius = 0,
}: {
  background?: "none" | "ink" | "violet";
  radius?: number;
} = {}) {
  const bg =
    background === "none"
      ? ""
      : `<rect width="512" height="512" rx="${radius}" fill="${background === "ink" ? BRAND.ink : BRAND.violet}"/>`;
  const bodyFill = background === "violet" ? "#FFFFFF" : BRAND.violet;
  const eye = background === "violet" ? BRAND.violet : BRAND.ink;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${bg}
<path d="M250 150 C232 112 246 64 294 42 C322 30 354 30 372 42 C350 48 332 64 318 86 C302 112 282 142 262 156 Z" fill="${BRAND.coral}"/>
<path d="M256 146 C352 146 410 224 416 326 C421 410 357 452 256 452 C155 452 91 410 96 326 C102 224 160 146 256 146 Z" fill="${bodyFill}"/>
<ellipse cx="212" cy="300" rx="22" ry="32" fill="${eye}"/>
<ellipse cx="300" cy="300" rx="22" ry="32" fill="${eye}"/>
</svg>`;
}

/** Stroke-drawn "ploomi" wordmark; the dot of the i is the coral plume. */
export function wordmarkSvg({ color = BRAND.ink }: { color?: string } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -40 904 300" width="904" height="300">
<g fill="none" stroke="${color}" stroke-width="28" stroke-linecap="round" stroke-linejoin="round">
  <path d="M44 60 V240"/>
  <circle cx="104" cy="120" r="60"/>
  <path d="M216 0 V180"/>
  <circle cx="328" cy="120" r="60"/>
  <circle cx="500" cy="120" r="60"/>
  <path d="M612 180 V110 A45 45 0 0 1 702 110 V180 M702 110 A45 45 0 0 1 792 110 V180"/>
  <path d="M844 74 V180"/>
</g>
<path d="M836 34 C826 14 832 -12 858 -24 C872 -30 888 -30 898 -24 C886 -20 876 -12 868 0 C860 14 850 28 842 36 Z" fill="${BRAND.coral}" transform="translate(-12 0)"/>
</svg>`;
}

/** Mark beside the wordmark. */
export function logoSvg({ color = BRAND.ink }: { color?: string } = {}) {
  const mark = markSvg()
    .replace(/^<svg[^>]*>/, "")
    .replace(/<\/svg>$/, "");
  const word = wordmarkSvg({ color })
    .replace(/^<svg[^>]*>/, "")
    .replace(/<\/svg>$/, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1240 320" width="1240" height="320">
<g transform="translate(0 0) scale(0.625)">${mark}</g>
<g transform="translate(340 30) scale(0.9)">${word}</g>
</svg>`;
}
