/**
 * The YaY NYC magazine (/magazine, since Dec 24, 2026): one article a day on what New Yorkers are about to search
 * for (dated city events, the season, real questions), written from sources by the daily magazine run
 * (.claude/skills/nyc-magazine/SKILL.md) and published with scripts/magazine-publish.mjs into data/magazine.json.
 * Learned from the HappyTLV magazine: city events and the season bring readers. Every page carries what search
 * engines and AI assistants read: an "In short" answer box, a table of contents, an FAQ, the sources, the photo
 * credits, and Article, FAQPage, BreadcrumbList and ImageObject data. Photos are Wikimedia Commons files checked
 * against the Commons API and stored in image_rights (kind page, key mag-<slug>-<n>), so the build self-hosts them.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { photoOf, type Photo } from './data';

export const MAG_PATH = '/magazine';
export const MAG_NAME = 'The YaY NYC Magazine';

/** ['p', html] | ['h2', text] | ['h3', text] | ['ul'|'ol', html[]] | ['table', head[], rows[][]] (cells are html) */
export type MagBlock = ['p' | 'h2' | 'h3', string] | ['ul' | 'ol', string[]] | ['table', string[], string[][]];
export interface MagImageRef { key: string; alt: string; after?: string | null }
export interface MagArticle {
  slug: string; title: string; dek: string; seo_title: string; description: string; focus: string; category: string;
  keywords: string[]; published: string; updated: string; timely_until: string | null;
  hero: MagImageRef | null; images: MagImageRef[];
  brief: string[]; blocks: MagBlock[]; faq: { q: string; a: string }[];
  sources: { title: string; outlet: string; url: string }[]; internal_links: string[]; words: number;
}

const file = () => join(process.cwd(), 'src', 'data', 'magazine.json');
const todayNY = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
let cache: MagArticle[] | null = null;
/** the articles live today, newest first. An article dated ahead stays off every page, the sitemap and the feeds
 * until the first build on that date in New York (the site rebuilds every 4 hours); YAY_MAG_PREVIEW=1 shows them. */
export function magArticles(): MagArticle[] {
  if (!cache) {
    const f = file();
    const all = (existsSync(f) ? (JSON.parse(readFileSync(f, 'utf-8')).articles as MagArticle[]) : [])
      .filter((a) => process.env.YAY_MAG_PREVIEW === '1' || a.published <= todayNY());
    cache = all.sort((x, y) => y.published.localeCompare(x.published) || (x.timely_until ?? '9999').localeCompare(y.timely_until ?? '9999'));
  }
  return cache;
}
export const magExists = () => magArticles().length > 0;
export const magPath = (a: MagArticle) => `${MAG_PATH}/${a.slug}`;
export const magPhoto = (r: MagImageRef | null | undefined): Photo | null => (r ? photoOf('page', r.key) : null);
export const readMinutes = (a: MagArticle) => Math.max(2, Math.round(a.words / 230));
export const magDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** the H2s with stable ids, for the table of contents and jump links in search results */
export function sections(a: MagArticle): { id: string; text: string }[] {
  return a.blocks.filter((b) => b[0] === 'h2').map((b, i) => ({ id: `s${i + 1}`, text: b[1] as string }));
}
/** the articles to show beside this one: same section first, then the newest */
export function related(a: MagArticle, n = 3): MagArticle[] {
  const rest = magArticles().filter((x) => x.slug !== a.slug);
  return [...rest.filter((x) => x.category === a.category), ...rest.filter((x) => x.category !== a.category)].slice(0, n);
}
export const CATEGORIES = ['Events', 'Food & Drink', 'Outdoors', 'Culture', 'Nightlife', 'City Guide'];
export const catSlug = (c: string) => c.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
