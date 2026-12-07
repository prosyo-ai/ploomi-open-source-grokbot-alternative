import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { PIP_COLORS, pipSvg } from "./pip-art.ts";
import { BRAND } from "./ploo-art.ts";

const root = new URL("../../../", import.meta.url);
const path = (name: string) => fileURLToPath(new URL(name, root));
const brandDir = "packages/ui-tokens/assets/brand";

async function png(svg: string, name: string, size: number, opaque = false) {
  let image = sharp(Buffer.from(svg), { density: 144 }).resize(size, size);
  if (opaque) image = image.flatten({ background: BRAND.ink });
  await image.png({ compressionLevel: 9 }).toFile(path(name));
}

await writeFile(path(`${brandDir}/pip.svg`), pipSvg());
await writeFile(path(`${brandDir}/pip-icon.svg`), pipSvg({ background: "ink", radius: 224 }));
for (const variant of Object.keys(PIP_COLORS))
  await png(pipSvg({ variant }), `${brandDir}/pip-${variant}.png`, 1024);
await png(pipSvg({ background: "ink" }), `${brandDir}/pip-icon.png`, 512, true);
console.log("Pip rendered");
