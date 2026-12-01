// Generates the app icons from one drawing. Run: npm run icons  (needs the "sharp" dev dependency)
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const TEAL = "#0f766e";

/**
 * rounded: true  => rounded corners on a transparent background (normal icons, favicon)
 * rounded: false => full-bleed square (maskable / Apple icons: the OS applies its own shape)
 * scale shrinks the drawing towards the centre so a maskable icon keeps it inside the safe zone.
 */
function drawing({ rounded, scale }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ""} fill="${TEAL}"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <g fill="#ffffff" fill-opacity="0.35">
      <rect x="128" y="288" width="64" height="96" rx="12"/>
      <rect x="224" y="240" width="64" height="144" rx="12"/>
      <rect x="320" y="176" width="64" height="208" rx="12"/>
    </g>
    <g fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round">
      <line x1="104" y1="408" x2="408" y2="408" stroke-width="20" stroke-opacity="0.6"/>
      <polyline points="120,300 216,232 280,264 392,140" stroke-width="28"/>
      <polyline points="332,132 392,140 384,200" stroke-width="28"/>
    </g>
  </g>
</svg>
`;
}

const normal = drawing({ rounded: true, scale: 1 });
const maskable = drawing({ rounded: false, scale: 0.8 });
const apple = drawing({ rounded: false, scale: 0.9 });

async function png(svg, size, name) {
  await sharp(Buffer.from(svg), { density: 384 })
    .resize(size, size)
    .png()
    .toFile(join(out, name));
  console.log(`wrote public/${name}`);
}

await mkdir(out, { recursive: true });
await writeFile(join(out, "icon.svg"), normal);
await writeFile(join(out, "favicon.svg"), normal);
await png(normal, 192, "pwa-192x192.png");
await png(normal, 512, "pwa-512x512.png");
await png(maskable, 512, "pwa-maskable-512x512.png");
await png(apple, 180, "apple-touch-icon.png");
console.log("done: commit the files in public/");
