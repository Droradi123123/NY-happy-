#!/usr/bin/env node
/**
 * The magazine's publish step (.claude/skills/nyc-magazine/SKILL.md, section 5). Run from the repo root or site/.
 *
 *   node site/scripts/magazine-publish.mjs images  magazine/drafts/<file>.md
 *       prints the SQL that finds each photo's license: first among photos already approved in image_rights
 *       (no Commons call needed), then one batched Commons API call through pg_net for the rest.
 *   node site/scripts/magazine-publish.mjs publish magazine/drafts/<file>.md [--date YYYY-MM-DD]
 *       validates the draft against magazine/licenses/<slug>.json, writes it into site/src/data/magazine.json
 *       and prints the image_rights insert (kind page, key mag-<slug>-<n>) that makes the build fetch the photos.
 *   node site/scripts/magazine-publish.mjs list
 *       the articles in magazine.json by date (live and scheduled).
 *
 * A drawing of our own needs no license: hero: {own: "<name>", alt: "..."} (files in site/public/art, magazine/art/export.mjs).
 * quiz: "<id>" puts a quiz (site/src/data/quizzes) at the top of the page; quiz_links: true adds the way to the quizzes.
 *
 * magazine/licenses/<slug>.json: [{file, license, license_url, author, author_url, width, height, thumb_url,
 * source_page, description, mime}], one per photo, as Commons (or the approved image_rights row) states it.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = join(ROOT, 'site', 'src', 'data', 'magazine.json');
const LIC = join(ROOT, 'magazine', 'licenses');
const OK_LICENSE = /^(CC0|Public domain|PD|CC BY(-SA)? \d(\.\d)?( [A-Za-z-]+)?|CC BY(-SA)?( \d(\.\d)?)?)$/i;
const CATEGORIES = ['Events', 'Food & Drink', 'Outdoors', 'Culture', 'Nightlife', 'City Guide'];

const die = (m) => { console.error(`magazine-publish: ${m}`); process.exit(1); };
const sq = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
const resolve = (p) => (existsSync(p) ? p : join(ROOT, p));

function readDraft(path) {
  const raw = readFileSync(resolve(path), 'utf-8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) die(`${path}: no YAML front matter`);
  return { meta: yaml.load(m[1]), body: m[2], file: basename(path) };
}
const photoList = (meta) => [meta.hero && { ...meta.hero, after: null }, ...(meta.images ?? []).map((i) => ({ ...i, after: i.after_section ?? null }))].filter(Boolean);

// ---------- markdown to blocks ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function inline(s) {
  let h = esc(s.trim());
  h = h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => (u.startsWith('/') ? `<a href="${u}">${t}</a>` : `<a href="${u}" rel="noopener" target="_blank">${t}</a>`));
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return h;
}
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c));
function parseBody(md) {
  const lines = md.replace(/\r/g, '').split('\n');
  const blocks = []; const brief = []; const faq = [];
  let inFaq = false; let q = null; let para = [];
  const flush = () => {
    if (!para.length) return;
    const text = inline(para.join(' ')); para = [];
    if (inFaq) { if (q) q.a = q.a ? `${q.a} ${text}` : text; } else blocks.push(['p', text]);
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) { flush(); continue; }
    if (/^>\s*/.test(l)) {
      flush();
      const t = l.replace(/^>\s*/, '');
      if (/^- /.test(t)) brief.push(inline(t.slice(2)));
      continue;
    }
    if (/^## /.test(l)) { flush(); const h = l.slice(3).trim(); if (/^FAQ$/i.test(h)) { inFaq = true; } else { inFaq = false; blocks.push(['h2', h]); } continue; }
    if (/^### /.test(l)) { flush(); const h = l.slice(4).trim(); if (inFaq) { q = { q: h, a: '' }; faq.push(q); } else blocks.push(['h3', h]); continue; }
    if (/^\|/.test(l)) {
      flush();
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) { if (!/^\|[\s:|-]+\|$/.test(lines[i].trim())) rows.push(cells(lines[i])); i++; }
      i--; blocks.push(['table', rows[0], rows.slice(1)]); continue;
    }
    if (/^(- |\d+\. )/.test(l)) {
      flush();
      const ordered = /^\d+\. /.test(l); const items = [];
      while (i < lines.length && /^(- |\d+\. )/.test(lines[i])) {
        let item = lines[i].replace(/^(- |\d+\. )/, '');
        while (i + 1 < lines.length && /^\s{2,}\S/.test(lines[i + 1])) item += ` ${lines[++i].trim()}`;
        items.push(inline(item)); i++;
      }
      i--; blocks.push([ordered ? 'ol' : 'ul', items]); continue;
    }
    para.push(l);
  }
  flush();
  return { blocks, brief, faq: faq.map((f) => ({ q: f.q, a: f.a.replace(/<[^>]+>/g, '') })) };
}

// ---------- checks ----------
function validate(meta, parsed, licenses) {
  const errs = [];
  const need = ['title', 'dek', 'focus', 'seo_title', 'meta_description', 'category', 'slug', 'sources', 'hero'];
  for (const k of need) if (!meta[k]) errs.push(`missing ${k}`);
  if (meta.title?.length > 70) errs.push(`title is ${meta.title.length} chars (70 max)`);
  if (meta.discover_title?.length > 90) errs.push(`discover_title is ${meta.discover_title.length} chars (90 max)`);
  if (meta.seo_title?.length > 60) errs.push(`seo_title is ${meta.seo_title.length} chars (60 max)`);
  const dl = meta.meta_description?.length ?? 0;
  if (dl < 110 || dl > 160) errs.push(`meta_description is ${dl} chars (110 to 160)`);
  // The page tells readers the day the sources were read: that is the day in `verified`, never the publish date.
  if (!/^20\d\d-\d\d-\d\d/.test(String(meta.verified ?? ''))) errs.push('verified must start with the date the sources were read (YYYY-MM-DD: ...)');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(meta.slug ?? '')) errs.push('slug must be lowercase words joined by hyphens');
  if (!CATEGORIES.includes(meta.category)) errs.push(`category must be one of ${CATEGORIES.join(', ')}`);
  const f = (meta.focus ?? '').toLowerCase();
  if (f && !meta.seo_title.toLowerCase().includes(f.split(' ').slice(0, 3).join(' '))) errs.push('seo_title should carry the focus phrase');
  if (parsed.brief.length < 3) errs.push(`"In short" has ${parsed.brief.length} bullets (3 to 5)`);
  if (parsed.faq.length < 3) errs.push(`FAQ has ${parsed.faq.length} questions (3 at least)`);
  if (parsed.faq.some((x) => !x.a)) errs.push('an FAQ question has no answer');
  const h2 = parsed.blocks.filter((b) => b[0] === 'h2').length;
  if (h2 < 3) errs.push(`${h2} sections (4 to 7 expected)`);
  if (!(meta.sources ?? []).every((s) => /^https:\/\//.test(s.url ?? ''))) errs.push('every source needs an https url');
  const all = JSON.stringify([meta.title, meta.discover_title ?? '', meta.dek, meta.seo_title, meta.meta_description, parsed, (meta.sources ?? []).map((s) => s.title)]);
  if (/[\u2013\u2014]/.test(all)) errs.push('an em or en dash is in the text');
  if (/\b(undefined|null|NaN)\b/.test(all.replace(/"(q|a)":/g, ''))) errs.push('the words undefined, null or NaN are in the text');
  for (const p of photoList(meta)) {
    if (p.own) { if (!existsSync(join(ROOT, 'site', 'public', 'art', `${p.own}-1600.webp`))) errs.push(`no drawing ${p.own} in site/public/art`); if (!p.alt) errs.push(`${p.own}: alt text missing`); continue; }
    const l = licenses.find((x) => x.file === p.file);
    if (!l) errs.push(`no license record for ${p.file} (run the images step)`);
    else if (!OK_LICENSE.test(l.license ?? '')) errs.push(`${p.file}: license "${l.license}" is not CC0, public domain, CC BY or CC BY-SA`);
    if (!p.alt) errs.push(`${p.file}: alt text missing`);
    if (p.after && !parsed.blocks.some((b) => b[0] === 'h2' && b[1] === p.after)) errs.push(`${p.file}: after_section "${p.after}" is not an H2`);
  }
  const hero = licenses.find((x) => x.file === meta.hero?.file);
  if (hero && !meta.hero.own && hero.width < 1200) errs.push(`hero is ${hero.width}px wide (1200 at least)`);
  return errs;
}

/** now in New York with its offset: 2026-12-26T11:05:00-05:00 */
const nowNY = () => {
  const d = new Date(); const tz = 'America/New_York';
  const off = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(d).find((p) => p.type === 'timeZoneName').value.replace('GMT', '');
  const t = new Intl.DateTimeFormat('sv-SE', { timeZone: tz, dateStyle: 'short', timeStyle: 'medium' }).format(d).replace(' ', 'T');
  return `${t}${off}`;
};

// ---------- commands ----------
const [cmd, path, ...rest] = process.argv.slice(2);
const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : null; };
const store = () => (existsSync(DATA) ? JSON.parse(readFileSync(DATA, 'utf-8')) : { articles: [] });

if (cmd === 'list') {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  for (const a of store().articles.sort((x, y) => x.published.localeCompare(y.published))) console.log(`${a.published} ${a.published <= today ? 'live     ' : 'scheduled'} /magazine/${a.slug}`);
} else if (cmd === 'images') {
  if (!path) die('usage: images <draft.md>');
  const { meta } = readDraft(path);
  const files = photoList(meta).filter((p) => !p.own).map((p) => p.file);
  const list = files.map(sq).join(', ');
  console.log(`-- 1. photos already approved in image_rights (licence checked when they were added): reuse them\nselect distinct on (file_title) file_title as file, license, license_url, author, author_url, width, height, thumb_url, source_page, description, mime\n  from image_rights where status = 'approved' and file_title in (${list}) order by file_title, fetched_at desc;\n`);
  const titles = files.map((f) => encodeURIComponent(f.replace(/ /g, '_'))).join('%7C');
  console.log(`-- 2. only for files not found above: ask Commons (one call), then run query 3 a few seconds later\nselect net.http_get(url := 'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata&iiurlwidth=1280&iiextmetadatafilter=LicenseShortName%7CLicenseUrl%7CArtist%7CImageDescription&titles=${titles}', headers := '{"User-Agent":"YaYNYC-magazine/1.0 (https://yaynyc.com/editorial-policy)"}'::jsonb, timeout_milliseconds := 30000) as id;\n`);
  console.log(`-- 3. replace <id>\nselect p->>'title' as file, p->'imageinfo'->0->'extmetadata'->'LicenseShortName'->>'value' as license, p->'imageinfo'->0->'extmetadata'->'LicenseUrl'->>'value' as license_url,\n  regexp_replace(p->'imageinfo'->0->'extmetadata'->'Artist'->>'value', '<[^>]+>', '', 'g') as author, (regexp_match(p->'imageinfo'->0->'extmetadata'->'Artist'->>'value', 'href="([^"]+)"'))[1] as author_url,\n  (p->'imageinfo'->0->>'width')::int as width, (p->'imageinfo'->0->>'height')::int as height, p->'imageinfo'->0->>'thumburl' as thumb_url, p->'imageinfo'->0->>'descriptionurl' as source_page,\n  left(regexp_replace(p->'imageinfo'->0->'extmetadata'->'ImageDescription'->>'value', '<[^>]+>', '', 'g'), 300) as description, p->'imageinfo'->0->>'mime' as mime\n  from net._http_response r, jsonb_each((r.content::jsonb)->'query'->'pages') e(k, p) where r.id = <id>;\n`);
  console.log(`-- save the rows as JSON to magazine/licenses/${meta.slug}.json (an array, keys as above)`);
} else if (cmd === 'publish') {
  if (!path) die('usage: publish <draft.md> [--date YYYY-MM-DD]');
  const { meta, body } = readDraft(path);
  const licFile = join(LIC, `${meta.slug}.json`);
  const licenses = existsSync(licFile) ? JSON.parse(readFileSync(licFile, 'utf-8')) : [];
  const parsed = parseBody(body);
  const errs = validate(meta, parsed, licenses);
  if (errs.length) die(`${path} is not ready:\n  - ${errs.join('\n  - ')}`);
  const date = opt('--date') ?? basename(path).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) die('--date must be YYYY-MM-DD');
  const data = store();
  const old = data.articles.find((a) => a.slug === meta.slug);
  const clash = data.articles.find((a) => a.published === date && a.slug !== meta.slug);
  if (clash && !rest.includes('--allow-same-day')) die(`${clash.slug} is already set for ${date}: one article a day (or --allow-same-day)`);
  const photos = photoList(meta).map((p, i) => ({ key: p.own ? `own:${p.own}` : `mag-${meta.slug}-${i + 1}`, alt: p.alt, after: p.after, file: p.file }));
  const words = [meta.dek, ...parsed.brief, ...parsed.blocks.flatMap((b) => (b[0] === 'table' ? [] : [].concat(b[1]))), ...parsed.faq.flatMap((x) => [x.q, x.a])].join(' ').replace(/<[^>]+>/g, '').split(/\s+/).filter(Boolean).length;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const art = {
    slug: meta.slug, title: meta.title, ...(meta.discover_title ? { discover_title: meta.discover_title } : {}), dek: meta.dek, seo_title: meta.seo_title, description: meta.meta_description,
    focus: meta.focus, category: meta.category, keywords: meta.target_searches ?? [],
    published: old?.published && old.published <= today ? old.published : date,
    updated: old ? (date > today ? date : today) : date,
    checked: String(meta.verified).slice(0, 10),
    // the real time of a same-day publish or update (Google asks for a time and offset); a scheduled article is
    // released at midnight New York and needs none (magStamp in lib/magazine.ts)
    ...(old?.published_at ? { published_at: old.published_at } : !old && date === today ? { published_at: nowNY() } : {}),
    ...(old && old.published <= today && date <= today ? { updated_at: nowNY() } : {}),
    timely_until: meta.timely_until && meta.timely_until !== 'evergreen' ? String(meta.timely_until) : null,
    hero: { key: photos[0].key, alt: photos[0].alt, after: null }, images: photos.slice(1).map(({ key, alt, after }) => ({ key, alt, after })),
    brief: parsed.brief, blocks: parsed.blocks, faq: parsed.faq,
    sources: meta.sources.map((s) => ({ title: s.title, outlet: s.outlet, url: s.url })), internal_links: meta.internal_links ?? [], words,
    ...(meta.quiz ? { quiz: meta.quiz } : {}), ...(meta.quiz_links ? { quiz_links: true } : {}),
  };
  data.articles = [...data.articles.filter((a) => a.slug !== meta.slug), art].sort((x, y) => x.published.localeCompare(y.published));
  writeFileSync(DATA, `${JSON.stringify(data, null, 1)}\n`);
  console.log(`wrote /magazine/${art.slug} (${words} words, published ${art.published}) to site/src/data/magazine.json`);
  const rows = photos.filter((p) => !p.key.startsWith('own:')).map((p) => {
    const l = licenses.find((x) => x.file === p.file);
    return `('page', ${sq(p.key)}, ${sq(p.file)}, 'wikimedia_commons', ${sq(l.source_page ?? `https://commons.wikimedia.org/wiki/${p.file.replace(/ /g, '_')}`)}, ${sq(l.thumb_url)}, ${l.width ?? 'null'}, ${l.height ?? 'null'}, ${sq(l.mime ?? 'image/jpeg')}, ${sq(p.alt)}, ${sq(l.author)}, ${sq(l.author_url)}, ${sq(l.license)}, ${sq(l.license_url)}, ${sq(l.description)}, 'name', 'approved', ${sq(`magazine: ${meta.slug}`)})`;
  });
  if (rows.length) console.log(`\n-- run this (Supabase execute_sql) so the build downloads the photos:\ninsert into image_rights (subject_kind, subject_key, file_title, source, source_page, thumb_url, width, height, mime, title, author, author_url, license, license_url, description, match, status, reason)\nvalues\n  ${rows.join(',\n  ')}\non conflict (subject_kind, subject_key, file_title) do update set status = 'approved', title = excluded.title;`);
} else {
  die('commands: images <draft>, publish <draft> [--date YYYY-MM-DD], list');
}
