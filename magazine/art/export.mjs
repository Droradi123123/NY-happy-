// One of our own drawings into the files the magazine serves: site/public/art/<name>-1600.webp, -800.webp, -500.webp and
// <name>-og.jpg (1200x675, the share picture). Run from the repo root after npm install in site/.
//   node magazine/art/export.mjs <in.png> <name>
import { createRequire } from 'node:module';
const sharp = createRequire(new URL('../../site/package.json', import.meta.url))('sharp');
const [src, name] = process.argv.slice(2);
const dir = new URL('../../site/public/art/', import.meta.url).pathname;
for (const w of [1600, 800, 500]) await sharp(src).resize(w).webp({ quality: 82, effort: 6 }).toFile(`${dir}${name}-${w}.webp`);
await sharp(src).resize(1200, 675).jpeg({ quality: 84, mozjpeg: true }).toFile(`${dir}${name}-og.jpg`);
