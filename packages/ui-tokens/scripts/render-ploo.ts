import { mkdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { BRAND, logoSvg, markSvg, PLOO_VARIANTS, plooSvg, wordmarkSvg } from "./ploo-art.ts";

const root = new URL("../../../", import.meta.url);
const path = (name: string) => fileURLToPath(new URL(name, root));
const raster = (svg: string) => sharp(Buffer.from(svg), { density: 144 }).resize(1024, 1024);

async function png(svg: string, name: string, size: number, opaque = false) {
  let image = raster(svg).resize(size, size);
  if (opaque) image = image.flatten({ background: BRAND.ink });
  await image.png({ compressionLevel: 9 }).toFile(path(name));
}

const brandDir = "packages/ui-tokens/assets/brand";
await mkdir(path(brandDir), { recursive: true });
await mkdir(path("packages/ui-tokens/assets/Ploomi.icon/Assets"), { recursive: true });
await rm(path("packages/ui-tokens/assets/Ploomi.icon/Assets/orange-bot.png"), { force: true });

const files: Record<string, string> = {
  "ploo.svg": plooSvg(),
  "ploo-icon.svg": plooSvg({ background: "ink", radius: 224 }),
  "mark.svg": markSvg(),
  "mark-violet.svg": markSvg({ background: "violet", radius: 112 }),
  "wordmark.svg": wordmarkSvg(),
  "wordmark-light.svg": wordmarkSvg({ color: "#FFFFFF" }),
  "logo.svg": logoSvg(),
  "logo-light.svg": logoSvg({ color: "#FFFFFF" }),
};
for (const [name, svg] of Object.entries(files)) await writeFile(path(`${brandDir}/${name}`), svg);
for (const variant of PLOO_VARIANTS)
  await png(plooSvg({ variant }), `${brandDir}/ploo-${variant}.png`, 1024);

await png(plooSvg(), "packages/ui-tokens/assets/Ploomi.icon/Assets/ploo.png", 1024);
for (const variant of PLOO_VARIANTS.filter((v) => v !== "default"))
  await png(
    plooSvg({ variant, background: "ink" }),
    `packages/ui-tokens/assets/app-icons/${variant}.png`,
    512,
    true,
  );

const og = async (name: string) => {
  const mascot = await raster(plooSvg()).resize(500, 500).png().toBuffer();
  const word = await sharp(Buffer.from(wordmarkSvg({ color: "#FFFFFF" })), { density: 144 })
    .resize(560)
    .png()
    .toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: BRAND.ink } })
    .composite([
      { input: mascot, left: 70, top: 65 },
      { input: word, left: 580, top: 230 },
    ])
    .png()
    .toFile(path(name));
};
await og("apps/web/public/og-image.png");
await og(`${brandDir}/og-image.png`);
console.log("Ploo rendered");
