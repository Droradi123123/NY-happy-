/**
 * Share images for the pages Google is asked to index (Dec 5, 2026, owner approved). Google Discover picks pages
 * with a large image of their own (1200px wide or more, not a logo); until now almost every page shared the one
 * og-default.png. Each card here is 1200x675 (16:9), drawn from the page's own numbers at build time, so a price
 * or a count in the image is the same one the page shows.
 *
 * Text is drawn as vector paths from the site's own font (Bricolage Grotesque, the woff2 the site already ships),
 * so the image never depends on which fonts the build machine has. sharp (librsvg) turns the SVG into a JPEG.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { create } from 'fontkitten';
import sharp from 'sharp';
import { YELLOW, INK, Y_PATH } from './brand.mjs';

export const W = 1200, H = 675;
const C = { bg: '#16122B', bg2: '#221B45', white: '#FFFFFF', soft: '#CFC8EA', muted: '#9B94B8', coral: '#FF4F64', yellow: YELLOW, grid: '#FFFFFF' };

let fonts = null;
/** the font's default instance (ExtraBold). fontkitten 1.0.3 cannot build other weights from a WOFF2 file
 *  (getVariation reads it as a TTF and fails), so every line uses this weight and lighter text is set in a softer color. */
function font() {
  if (!fonts) {
    // found through Node's resolver from the site's package.json (the package exports ./LICENSE), so a hoisted or
    // nested node_modules layout works too
    let dir;
    try { dir = path.dirname(createRequire(path.join(process.cwd(), 'package.json')).resolve('@fontsource-variable/bricolage-grotesque/LICENSE')); }
    catch { dir = path.join(process.cwd(), 'node_modules/@fontsource-variable/bricolage-grotesque'); }
    const file = path.join(dir, 'files/bricolage-grotesque-latin-wght-normal.woff2');
    fonts = { base: create(fs.readFileSync(file)) };
  }
  return fonts.base;
}

/** characters the latin subset may lack, written the plain way */
const plain = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/ /g, ' ');

/** width of a string in px at `size` (no kerning; `track` is letter spacing in em) */
export function measure(text, size, weight = 800, track = 0) {
  const f = font(weight), k = size / f.unitsPerEm;
  let w = 0;
  for (const g of f.glyphsForString(plain(text))) w += g.advanceWidth * k + track * size;
  return w - (text.length ? track * size : 0);
}

/** one line of text as an SVG <path>, left edge at x, baseline at y */
export function textPath(text, x, y, size, { weight = 800, fill = C.white, track = 0, anchor = 'start' } = {}) {
  const f = font(weight), k = size / f.unitsPerEm;
  const glyphs = f.glyphsForString(plain(text));
  const width = measure(text, size, weight, track);
  let pen = anchor === 'end' ? x - width : anchor === 'middle' ? x - width / 2 : x;
  let d = '';
  for (const g of glyphs) {
    const p = g.path.scale(k, -k).translate(pen, y).toSVG();
    if (p) d += p;
    pen += g.advanceWidth * k + track * size;
  }
  return `<path d="${d}" fill="${fill}"/>`;
}

/** words broken into lines no wider than `max` */
export function wrap(text, size, max, weight = 800, track = 0) {
  const lines = [];
  let line = '';
  for (const word of plain(text).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next, size, weight, track) > max) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** the largest size from `sizes` at which the text fits in `maxLines` lines */
function fit(text, sizes, max, maxLines, weight = 800, track = 0) {
  for (const s of sizes) { const lines = wrap(text, s, max, weight, track); if (lines.length <= maxLines) return { size: s, lines }; }
  const s = sizes[sizes.length - 1];
  const lines = wrap(text, s, max, weight, track);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s+\S+$/, '') + '...'; }
  return { size: s, lines };
}

function frame(inner, glow = C.coral) {
  let grid = '';
  for (let x = 60; x < W; x += 60) grid += `M${x} 0V${H}`;
  for (let y = 60; y < H; y += 60) grid += `M0 ${y}H${W}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><radialGradient id="g" cx="0.82" cy="0.22" r="0.65"><stop offset="0" stop-color="${glow}" stop-opacity="0.30"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.bg2}"/><stop offset="1" stop-color="${C.bg}"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#b)"/><rect width="${W}" height="${H}" fill="url(#g)"/>
<path d="${grid}" stroke="${C.grid}" stroke-opacity="0.045" stroke-width="1"/>
${inner}</svg>`;
}

/** the mark and the wordmark, top left; the site and the date, bottom */
function chrome(updated) {
  const m = 46, x = 72, y = 56;
  const mark = `<g transform="translate(${x} ${y}) scale(${m / 64})"><rect width="64" height="64" rx="14" fill="${YELLOW}"/><path d="${Y_PATH}" fill="${INK}"/></g>`;
  const wy = y + 35, ws = 34;
  const w1 = measure('Y', ws, 800, -0.05), w2 = measure('a', ws, 800, -0.05);
  const word = textPath('Y', x + m + 14, wy, ws, { track: -0.05 }) + textPath('a', x + m + 14 + w1 - 1.5, wy, ws, { fill: C.coral, track: -0.05 })
    + textPath('Y NYC', x + m + 14 + w1 + w2 - 3, wy, ws, { track: -0.04 });
  const foot = textPath('yaynyc.com', 72, H - 50, 26, { weight: 700, fill: C.soft })
    + (updated ? textPath(updated, W - 72, H - 50, 24, { weight: 500, fill: C.muted, anchor: 'end' }) : '');
  return mark + word + foot;
}

/**
 * card: { kicker, title, sub?, stat?: { value, label }, chart?: { points: number[], start: string, end: string, from: string, to: string }, updated? }
 * kicker: the small coral line above the title; stat: one big number on the right; chart: a line across the bottom.
 */
export function cardSvg(card) {
  const L = 72, top = 178;
  const right = card.stat ? 760 : W - 72;
  const kicker = card.kicker ? textPath(card.kicker.toUpperCase(), L, top, 24, { weight: 700, fill: C.coral, track: 0.08 }) : '';
  const tSizes = card.chart ? [64, 58, 52, 48] : card.stat ? [72, 64, 58, 52] : [80, 72, 64, 58, 52];
  const t = fit(card.title, tSizes, right - L, card.chart ? 2 : 3, 800, -0.02);
  const lh = Math.round(t.size * 1.08);
  let y = top + 24 + t.size;
  let body = '';
  for (const line of t.lines) { body += textPath(line, L, y, t.size, { track: -0.02 }); y += lh; }
  y += 10 - lh + t.size * 0.35;
  if (card.sub && !card.chart) {
    const s = fit(card.sub, [32, 30, 28], right - L, 2, 450);
    y += 40;
    for (const line of s.lines) { body += textPath(line, L, y, s.size, { weight: 450, fill: C.soft }); y += Math.round(s.size * 1.3); }
  }
  if (card.stat) {
    const cx = 960, vs = [150, 132, 116, 100, 88, 76].find((z) => measure(card.stat.value, z, 800, -0.03) <= 296) ?? 64;
    body += `<rect x="790" y="190" width="340" height="300" rx="28" fill="#FFFFFF" fill-opacity="0.06" stroke="#FFFFFF" stroke-opacity="0.10"/>`;
    body += textPath(card.stat.value, cx, 330 + vs * 0.18, vs, { fill: C.yellow, anchor: 'middle', track: -0.03 });
    const ls = wrap(card.stat.label, 26, 290, 500);
    ls.slice(0, 3).forEach((line, i) => { body += textPath(line, cx, 410 + i * 34, 26, { weight: 500, fill: C.soft, anchor: 'middle' }); });
  }
  if (card.chart && card.chart.points.length >= 2) {
    const pts = card.chart.points, x0 = 150, x1 = W - 150, y0 = H - 140, y1 = Math.max(y + 40, 330);
    const lo = Math.min(...pts), hi = Math.max(...pts), span = hi - lo || 1;
    const px = (i) => x0 + (i / (pts.length - 1)) * (x1 - x0), py = (v) => y0 - ((v - lo) / span) * (y0 - y1);
    const line = pts.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join('');
    body += `<path d="${line}L${x1} ${y0 + 6}L${x0} ${y0 + 6}Z" fill="${C.yellow}" fill-opacity="0.10"/>`;
    body += `<path d="${line}" fill="none" stroke="${C.yellow}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`;
    body += `<circle cx="${px(0)}" cy="${py(pts[0])}" r="9" fill="${C.bg}" stroke="${C.yellow}" stroke-width="5"/>`;
    body += `<circle cx="${px(pts.length - 1)}" cy="${py(pts[pts.length - 1])}" r="11" fill="${C.yellow}"/>`;
    body += textPath(card.chart.start, px(0) - 24, py(pts[0]) + 14, 40, { anchor: 'end' });
    body += textPath(card.chart.end, px(pts.length - 1) + 24, py(pts[pts.length - 1]) + 14, 48, { fill: C.yellow });
    body += textPath(card.chart.from, x0, y0 + 40, 22, { weight: 500, fill: C.muted, anchor: 'middle' });
    body += textPath(card.chart.to, x1, y0 + 40, 22, { weight: 500, fill: C.muted, anchor: 'middle' });
  }
  return frame(chrome(card.updated) + kicker + body, card.chart ? C.yellow : C.coral);
}

export async function cardJpeg(card) {
  return sharp(Buffer.from(cardSvg(card))).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
}
