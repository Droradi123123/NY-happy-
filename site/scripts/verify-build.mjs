#!/usr/bin/env node
/**
 * The deploy gate. Fails the build (and so the deploy) when:
 *  1. anything from HappyTLV or fami-ly leaks into the output (separate brands, analytics, databases)
 *  2. a page lacks exactly one h1, a title, a description or a canonical
 *  3. "undefined", "null" or "NaN" reaches visible text or a meta tag
 *  4. an internal link points at a page that was not built
 *  5. an image has no alt text
 *  6. trivia / games: src/data/activities.json holds anything but reviewed public rows (a held field, an
 *     address-less venue, an unsourced night, "weekly" without a source saying so, a pinball-map-only lead),
 *     or internal markers (quarantine, noaddr, held_because, pinball-map leads) reach the built site
 *  7. SEO: an indexable page has no target keyword, or its keyword is missing from the title,
 *     the h1 or the meta description; two pages share a keyword, a title or a description
 *     (they would compete for the same search); a description is shorter than 70 or
 *     longer than 160 characters
 *  8. a redirect hides a built page, points to a missing one, or breaks Cloudflare's limits (2,000 static,
 *     100 dynamic, wildcards last, each source once)
 *  9. a ticket link lacks our ref (utm_source=yaynyc) or rel="sponsored"
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { NARRATION } from '../src/lib/barNarration.mjs';

const DIST = new URL('../dist/', import.meta.url).pathname;
const FORBIDDEN = ['happytlv', 'G-N6T36Y0ZJ8', 'ophzyckyiwsjhrkvmxlk', 'haxerrdwhndcbpetxsiu', 'a3afi93f09', 'fami-ly'];
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk(DIST);
const fail = [];

for (const f of files.filter((f) => /\.(html|js|json|txt|xml|css)$/.test(f))) {
  // the one allowed mention: the owner's "Our other sites" footer link (Dec 22, 2026); every other trace still fails
  const s = readFileSync(f, 'utf-8').toLowerCase().replaceAll('<a href="https://www.happytlv.com">happytlv</a>', '');
  for (const bad of FORBIDDEN) if (s.includes(bad.toLowerCase())) fail.push(`${relative(DIST, f)}: contains "${bad}" (isolation from HappyTLV)`);
}
const built = (p) => {
  const clean = decodeURIComponent(p.split(/[?#]/)[0]).replace(/\/$/, '');
  if (clean === '') return existsSync(join(DIST, 'index.html'));
  return [`${clean}.html`, `${clean}/index.html`, clean].some((c) => existsSync(join(DIST, c.replace(/^\//, ''))));
};
const pages = files.filter((f) => f.endsWith('.html'));
for (const f of pages) {
  const rel = relative(DIST, f);
  const html = readFileSync(f, 'utf-8');
  const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
  if (h1 !== 1) fail.push(`${rel}: ${h1} h1 elements`);
  if (!/<title>[^<]{8,}<\/title>/.test(html)) fail.push(`${rel}: missing title`);
  if (!/<meta name="description" content="[^"]{40,}"/.test(html)) fail.push(`${rel}: missing or short description`);
  if (!/<link rel="canonical"/.test(html)) fail.push(`${rel}: no canonical`);
  const text = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
  const m = text.match(/>[^<]*\b(undefined|NaN|null)\b[^<]*</) ?? text.match(/content="[^"]*\b(undefined|NaN|null)\b[^"]*"/);
  if (m) fail.push(`${rel}: "${m[1]}" in output: ${m[0].slice(0, 80)}`);
  for (const [, href] of html.matchAll(/<a [^>]*href="(\/[^"]*)"/g)) if (!href.startsWith('/data/') && !built(href)) fail.push(`${rel}: broken link ${href}`);
  for (const [img] of html.matchAll(/<img\b[^>]*>/g)) if (!/\balt="/.test(img)) fail.push(`${rel}: image without alt`);
  // every ticket link carries our ref and rel="sponsored"
  for (const [a] of html.matchAll(/<a\b[^>]*data-ev="tickets"[^>]*>/g))
    if (!/utm_source=yaynyc/.test(a) || !/rel="[^"]*\bsponsored\b/.test(a)) fail.push(`${rel}: ticket link without ref or rel="sponsored": ${a.slice(0, 100)}`);
}
// ---------- trivia, music bingo, games: only reviewed public records ----------
{
  const actFile = new URL('../src/data/activities.json', import.meta.url).pathname;
  if (existsSync(actFile)) {
    const raw = readFileSync(actFile, 'utf-8');
    const act = JSON.parse(raw);
    for (const bad of ['held_because', 'wb_evidence', 'quarantine', 'pinball_only', '"publish": false']) if (raw.includes(bad)) fail.push(`activities.json: contains "${bad}" (internal data)`);
    for (const [k, v] of Object.entries(act.venues)) {
      if (k.endsWith('--noaddr') || !v.address || !v.borough) fail.push(`activities.json: venue ${k} has no verified address`);
      if (!['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'].includes(v.borough)) fail.push(`activities.json: venue ${k} is outside the five boroughs (${v.borough})`);
    }
    for (const t of act.trivia) {
      if (!act.venues[t.v]) fail.push(`activities.json: ${t.key} has no venue`);
      if (!t.sources?.length) fail.push(`activities.json: ${t.key} has no source`);
      if (/weekly|every week/i.test(t.rec) && t.recKind !== 'weekly_stated' && !/every other week/i.test(t.rec)) fail.push(`activities.json: ${t.key} says "${t.rec}" without a source stating it`);
      if (t.prize && !t.prizeSource) fail.push(`activities.json: ${t.key} prize without a source`);
    }
    for (const g of act.games) {
      if (!g.sources?.some((x) => x.type !== 'crowdsourced')) fail.push(`activities.json: game ${g.key} rests on a crowdsourced map only`);
      if ((g.hours || g.cost) && !g.sources.some((x) => x.type === 'official')) fail.push(`activities.json: game ${g.key} shows hours or prices without an official source`);
    }
  }
  for (const f of files.filter((f) => /\.(html|json|xml|txt)$/.test(f))) {
    const t = readFileSync(f, 'utf-8');
    for (const bad of ['--noaddr', 'held_because', 'pinballnyc.com', 'Pinball NYC locator', 'quarantine']) if (t.includes(bad)) fail.push(`${relative(DIST, f)}: contains "${bad}" (internal trivia/games data)`);
  }
}

// ---------- SEO ----------
const decode = (t) => t.replace(/&amp;/g, '&').replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const words = (t) => new Set(decode(t).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’]/g, '').split(/[^a-z0-9$]+/).filter(Boolean));
const STOP = new Set(['in', 'at', 'the', 'a', 'an', 'of', 'and', 'for', 'on', 'to', 'by', 'with']);
const has = (set, w) => set.has(w) || set.has(`${w}s`) || set.has(w.replace(/s$/, '')) || set.has(w.replace(/es$/, '')) || set.has(w.replace(/ies$/, 'y')) || set.has(w.replace(/y$/, 'ies'));
const seen = { kw: new Map(), title: new Map(), desc: new Map() };
const warn = [];
for (const f of pages) {
  const rel = relative(DIST, f);
  const html = readFileSync(f, 'utf-8');
  if (/<meta name="robots" content="noindex/.test(html)) continue;
  const title = decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
  const desc = decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '');
  const h1 = decode((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '').replace(/<[^>]+>/g, ' '));
  const kw = decode(html.match(/<html[^>]*data-kw="([^"]*)"/)?.[1] ?? '');
  if (!kw) { fail.push(`${rel}: no target keyword`); continue; }
  const need = [...words(kw)].filter((w) => !STOP.has(w));
  for (const [where, text] of [['title', title], ['h1', h1], ['description', desc]]) {
    const got = words(text);
    const miss = need.filter((w) => !has(got, w));
    if (miss.length) fail.push(`${rel}: keyword "${kw}" not in ${where} (missing: ${miss.join(', ')})`);
  }
  if (desc.length < 70 || desc.length > 160) fail.push(`${rel}: description is ${desc.length} characters (70-160)`);
  if (title.length > 60) warn.push(`${rel}: title ${title.length} characters`);
  for (const [k, v] of [['kw', kw.toLowerCase()], ['title', title], ['desc', desc]]) {
    if (seen[k].has(v)) fail.push(`${rel}: same ${k === 'kw' ? 'keyword' : k === 'desc' ? 'description' : 'title'} as ${seen[k].get(v)}: "${v.slice(0, 70)}"`);
    else seen[k].set(v, rel);
  }
}
// ---------- titles end whole (Jan 2, 2027): 28 titles were cut inside "(Jan 2027)" and read "... Bars and Deals (Jan".
// No page's title, noindexed ones included, may hold a bracket that never closes or end on a dangling little word.
// lib/seo.ts fitTitle guarantees both for any name in the data, so a failure here is a code fault, not a bad listing.
for (const f of pages) {
  const t = decode(readFileSync(f, 'utf-8').match(/<title>([^<]*)<\/title>/)?.[1] ?? '').replace(/ \| YaY NYC$/, '').trim();
  let depth = 0;
  for (const ch of t) { if (ch === '(' || ch === '[') depth++; else if ((ch === ')' || ch === ']') && depth) depth--; }
  if (depth) fail.push(`${relative(DIST, f)}: title has an unclosed bracket: "${t}"`);
  if (/(?:\s(?:and|or|in|at|for|from|with|the|of|a|an|near|&|\+)|[,:;|(\[\-–—])$/i.test(t)) fail.push(`${relative(DIST, f)}: title is cut mid-phrase: "${t}"`);
}
// sitemap <-> pages: no "Submitted URL not found / marked noindex", no indexable page left out.
// sitemap-full.xml lists every indexable page (Bing, IndexNow); sitemap.xml is the Google core: it must not hold a
// page that tells Google noindex (<meta name="googlebot" ...>), and such a page must be in the full one only.
const read = (n) => (existsSync(join(DIST, n)) ? readFileSync(join(DIST, n), 'utf-8') : '');
const locs = (xml) => new Set([...xml.matchAll(/<loc>https:\/\/yaynyc\.com([^<]*)<\/loc>/g)].map(([, u]) => u || '/'));
const inMap = locs(read('sitemap-full.xml')), inCore = locs(read('sitemap.xml'));
if (!inMap.size) fail.push('sitemap-full.xml: missing or empty');
if (!inCore.size) fail.push('sitemap.xml: missing or empty');
for (const u of inCore) if (!inMap.has(u)) fail.push(`sitemap.xml: ${u} is not in sitemap-full.xml`);
for (const u of inMap) {
  if (!built(u)) { fail.push(`sitemap-full.xml: ${u} is not a built page`); continue; }
  const f = u === '/' ? join(DIST, 'index.html') : join(DIST, `${u.slice(1)}.html`);
  const h = existsSync(f) ? readFileSync(f, 'utf-8') : '';
  if (/<meta name="robots" content="noindex/.test(h)) fail.push(`sitemap-full.xml: ${u} is noindex`);
  const g = /<meta name="googlebot" content="noindex/.test(h);
  if (g && inCore.has(u)) fail.push(`sitemap.xml: ${u} tells Google noindex`);
  if (!g && !inCore.has(u)) fail.push(`sitemap.xml: Google-indexable page ${u} is missing`);
}
for (const f of pages) {
  const html = readFileSync(f, 'utf-8');
  if (/<meta name="robots" content="noindex/.test(html)) continue;
  const u = '/' + relative(DIST, f).replace(/\.html$/, '').replace(/^index$/, '');
  if (!inMap.has(u)) fail.push(`sitemap-full.xml: indexable page ${u} is missing`);
}
// redirects: a line must not hide a page this build has (Cloudflare serves the redirect first), and
// must not send people to a page that is not there
const rd = existsSync(join(DIST, '_redirects')) ? readFileSync(join(DIST, '_redirects'), 'utf-8') : '';
for (const line of rd.split('\n')) {
  const [from, to] = line.trim().split(/\s+/);
  if (!from || from.startsWith('#') || from.includes('*') || from.includes(':')) continue;
  if (built(from)) fail.push(`_redirects: ${from} is a built page (the redirect hides it)`);
  if (to?.startsWith('/') && !to.includes('*') && !to.includes(':') && !built(to.split(/[?#]/)[0])) fail.push(`_redirects: ${from} -> ${to}, which is not a built page`);
}
// Jan 2, 2027: an old URL must never lead Google into a page closed to it, and a URL that was published must not turn
// into a 404: every page Google has shown and every guide ever published is built or redirected. The second half
// needs the lines of scripts/ended-redirects.mjs (a plain `astro build` and the fixture have none).
{
  const data = (n) => JSON.parse(readFileSync(new URL(`../src/data/${n}`, import.meta.url), 'utf-8'));
  const rules = rd.split('\n').map((l) => l.trim().split(/\s+/)).filter(([f]) => f && !f.startsWith('#'));
  const closed = new Map();
  const isClosed = (u) => {
    if (!closed.has(u)) {
      const f = u === '/' ? join(DIST, 'index.html') : [join(DIST, `${u.slice(1)}.html`), join(DIST, u.slice(1), 'index.html')].find((x) => existsSync(x));
      closed.set(u, !!f && existsSync(f) && /<meta name="(robots|googlebot)" content="noindex/.test(readFileSync(f, 'utf-8')));
    }
    return closed.get(u);
  };
  if (process.env.YAY_FIXTURE !== '1') for (const [from, to] of rules) if (to?.startsWith('/') && !/[:*]/.test(to) && isClosed(to.split(/[?#]/)[0])) fail.push(`_redirects: ${from} -> ${to}, which is closed to Google (noindex)`);
  const slugs = data('guide-slugs.json').slugs.map((s) => `/blog/${s}`);
  if (rd.includes('scripts/ended-redirects.mjs')) {
    const from = new Set(rules.map(([f]) => f));
    for (const u of new Set([...data('search-kept.json').paths, ...(data('proof.json').everInSearch ?? []), ...slugs]))
      if (/^\/(blog|bars|happy-hours|parties)\/[a-z0-9/-]+$/.test(u) && !built(u) && !from.has(u)) fail.push(`${u}: published before, now neither a page nor a redirect`);
  } else console.log('  old URLs: not checked (scripts/ended-redirects.mjs has not run on this build)');
  const unlisted = [...inMap].filter((u) => /^\/blog\/[^/]+$/.test(u) && !slugs.includes(u));
  if (unlisted.length && process.env.YAY_FIXTURE !== '1') console.warn(`! add to src/data/guide-slugs.json: ${unlisted.map((u) => u.slice(6)).join(', ')}`);
}
// Cloudflare limits: 2,000 static and 100 dynamic (* or :placeholder) rules, 1,000 characters a line;
// a dynamic rule goes after every static one (so it never catches a URL a later static line is for),
// and each source appears once
{
  const rules = rd.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const dyn = (l) => /[*:]/.test(l.split(/\s+/)[0]);
  const nStatic = rules.filter((l) => !dyn(l)).length, nDyn = rules.length - nStatic;
  if (nStatic > 2000) fail.push(`_redirects: ${nStatic} static rules (Cloudflare allows 2,000)`);
  if (nDyn > 100) fail.push(`_redirects: ${nDyn} dynamic rules (Cloudflare allows 100)`);
  const firstDyn = rules.findIndex(dyn);
  if (firstDyn >= 0 && rules.slice(firstDyn).some((l) => !dyn(l))) fail.push(`_redirects: a wildcard rule (${rules[firstDyn]}) comes before static rules; wildcards go last`);
  for (const l of rules) if (l.length > 1000) fail.push(`_redirects: line over 1,000 characters: ${l.slice(0, 60)}`);
  const seenFrom = new Set();
  for (const l of rules) { const f = l.split(/\s+/)[0]; if (seenFrom.has(f)) fail.push(`_redirects: ${f} appears twice`); seenFrom.add(f); }
  console.log(`  redirects: ${nStatic} static, ${nDyn} dynamic`);
}
for (const w of warn.filter((w) => w.startsWith('_redirects'))) console.warn(`! ${w}`);
const longTitles = warn.filter((w) => !w.startsWith('_redirects'));
if (longTitles.length) console.warn(`! ${longTitles.length} title(s) over 60 characters (names too long to cut without losing the keyword), e.g. ${longTitles[0]}`);

// Dec 19, 2026: one source of truth. Every card of a bar, on every list, guide and map page, shows the same times
// and deal as the bar's own page (both render from the record; a hand-built list that drifts fails the build)
{
  const ent = (x) => x.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
  const truth = new Map();
  for (const f of pages.filter((f) => /\/bars\/[^/]+\.html$/.test(f))) {
    const m = readFileSync(f, 'utf-8').match(/<section class="dealcard"[^>]*?data-sch="([^"]*)"[^>]*?data-deal(?:="([^"]*)")?/);
    if (m) truth.set(f.split('/').pop().replace(/\.html$/, ''), { sch: ent(m[1]), deal: ent(m[2] ?? '') });
  }
  let n = 0;
  for (const f of pages) {
    const html = readFileSync(f, 'utf-8');
    for (const m of html.matchAll(/<article class="xcard"[^>]*?data-s="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)) {
      const t = truth.get(m[1]); if (!t) continue;
      const sch = m[2].match(/<p class="sch"[^>]*>([\s\S]*?)<\/p>/);
      const deal = m[2].match(/<p class="deal"[^>]*>([\s\S]*?)<\/p>/);
      n++;
      if (sch && ent(sch[1].replace(/<[^>]+>/g, '')) !== t.sch) fail.push(`${relative(DIST, f)}: card for ${m[1]} shows "${ent(sch[1])}" but the bar page says "${t.sch}"`);
      if (deal && t.deal && ent(deal[1].replace(/<[^>]+>/g, '')) !== t.deal) fail.push(`${relative(DIST, f)}: card for ${m[1]} shows deal "${ent(deal[1])}" but the bar page says "${t.deal}"`);
    }
  }
  console.log(`  consistency: ${n} bar cards on ${pages.length} pages match their bar page (${truth.size} bars)`);
}
// Jan 2, 2027: bar pages speak about the bar, not about our database. Fails on a sentence that reads out a record field
// (src/lib/barNarration.mjs), on "the deal is not published" next to an offer, and on FAQ data that is not the visible FAQ
{
  const plain = (x) => decode(x.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const NO_DEAL = /\b(deal|offers?) (itself )?(is|are) not (published|listed|named)|\btimes but not (the deal|what is discounted)|\bno (published )?deals? (is|are) (listed|published)/i;
  for (const f of pages.filter((f) => /\/bars\/[^/]+\.html$/.test(f))) {
    const rel = relative(DIST, f);
    const html = readFileSync(f, 'utf-8');
    const prose = [...html.matchAll(/<section class="section (?:about|faq)"[^>]*>([\s\S]*?)<\/section>/g)].flatMap((m) => [...m[1].matchAll(/<(p|summary)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((x) => plain(x[2])));
    const inShort = plain(html.match(/<p class="in-short"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '');
    for (const p of [...prose, inShort]) for (const re of NARRATION) { const m = p.match(re); if (m) { fail.push(`${rel}: reads out a record field: "${m[0]}" in "${p.slice(0, 90)}"`); break; } }
    const deal = html.match(/<section class="dealcard"[^>]*?data-deal="([^"]+)"/)?.[1] || /<ul class="menu-list"/.test(html);
    if (deal && [...prose, inShort].some((p) => NO_DEAL.test(p))) fail.push(`${rel}: says the deal is not published and shows one`);
    const shown = [...(html.match(/<section class="section faq"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '').matchAll(/<summary\b[^>]*>([\s\S]*?)<\/summary>\s*<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => `${plain(m[1])} ${plain(m[2])}`);
    const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])).flat().find((x) => x['@type'] === 'FAQPage');
    const said = (ld?.mainEntity ?? []).map((q) => `${q.name} ${q.acceptedAnswer.text}`.replace(/\s+/g, ' ').trim());
    if (ld ? said.length < 2 || said.join('|') !== shown.join('|') : shown.length >= 2) fail.push(`${rel}: FAQ data (${said.length}) is not the visible FAQ (${shown.length})`);
  }
}
const uniq = [...new Set(fail)];
if (uniq.length) {
  console.error(`✗ verify-build: ${uniq.length} problem(s)\n` + uniq.slice(0, 60).map((x) => `  - ${x}`).join('\n'));
  process.exit(1);
}
// data quality, from /data/quality.json (built from the live records): printed on every build
try {
  const q = JSON.parse(readFileSync(join(DIST, 'data', 'quality.json'), 'utf-8'));
  console.log(`  data quality: ${q.useful.pct}% of ${q.bars} bars have a deal read in the last ${q.fresh_days} days · no deal ${q.no_deal.pct}% · read over ${q.fresh_days} days ago ${q.stale.pct}% · both ${q.no_deal_and_stale.pct}% · copy names another neighborhood ${q.copy_names_other_hood.count}`);
} catch { /* fixture builds may not have it */ }
console.log(`✓ verify-build: ${pages.length} pages, ${inMap.size} in the full sitemap (${inCore.size} in Google's), ${seen.kw.size} target keywords (one per page, each in title + h1 + description), no isolation leaks, no broken internal links`);
