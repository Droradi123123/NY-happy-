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
/** key: an image_rights key, or own:<name> for a drawing of ours in site/public/art (magazine/art/export.mjs) */
export interface MagImageRef { key: string; alt: string; after?: string | null }
export interface MagArticle {
  /** discover_title: the story headline shown in Google Discover, the feed and social cards (og:title); the H1 and the
   * <title> keep the search phrase. It states the finding: nothing held back, nothing the article does not say. */
  slug: string; title: string; discover_title?: string; dek: string; seo_title: string; description: string; focus: string; category: string;
  keywords: string[]; published: string; updated: string; published_at?: string; updated_at?: string; checked?: string; timely_until: string | null;
  hero: MagImageRef | null; images: MagImageRef[];
  brief: string[]; blocks: MagBlock[]; faq: { q: string; a: string }[];
  sources: { title: string; outlet: string; url: string }[]; internal_links: string[]; words: number;
  /** a quiz (src/data/quizzes/<id>.json) played at the top of the page in place of the lead picture */
  quiz?: string;
  /** an article near the quizzes: a slim row to them under the headline and big cards further down (QuizTeaser.astro) */
  quiz_links?: boolean;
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
const ownArt = (key: string): Photo => { const n = `/art/${key.slice(4)}`; return { kind: 'page', key, src: `${n}-1600.webp`, mid: `${n}-800.webp`, thumb: `${n}-500.webp`, og: `${n}-og.jpg`, w: 1600, h: 900,
  title: null, author: 'YaY NYC', authorUrl: null, license: 'Illustration by YaY NYC', licenseUrl: null, page: 'https://yaynyc.com/editorial-policy', file: key, source: 'own' }; };
export const magPhoto = (r: MagImageRef | null | undefined): Photo | null => (!r ? null : r.key.startsWith('own:') ? ownArt(r.key) : photoOf('page', r.key));
export const readMinutes = (a: MagArticle) => Math.max(2, Math.round(a.words / 230));
/** a date with its time and New York offset, as Google asks for in article dates. An article scheduled ahead is
 * released at midnight New York; one published the same day carries the time it was published (published_at). */
export const magStamp = (d: string) => {
  const off = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'longOffset' }).formatToParts(new Date(`${d}T05:00:00Z`)).find((p) => p.type === 'timeZoneName')!.value.replace('GMT', '');
  return `${d}T00:00:00${off || '-05:00'}`;
};
export const magPublished = (a: MagArticle) => a.published_at ?? magStamp(a.published);
export const magUpdated = (a: MagArticle) => a.updated_at ?? (a.updated === a.published ? magPublished(a) : magStamp(a.updated));
export const magDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** the H2s with stable ids, for the table of contents and jump links in search results */
export function sections(a: MagArticle): { id: string; text: string }[] {
  return a.blocks.filter((b) => b[0] === 'h2').map((b, i) => ({ id: `s${i + 1}`, text: b[1] as string }));
}
/** the articles to show beside this one: the ones it links to first, then its section, then the newest */
export function related(a: MagArticle, n = 3): MagArticle[] {
  const rest = magArticles().filter((x) => x.slug !== a.slug);
  const rank = (x: MagArticle) => (a.internal_links.includes(magPath(x)) ? 0 : x.category === a.category ? 1 : 2);
  return rest.map((x, i) => ({ x, i })).sort((p, q) => rank(p.x) - rank(q.x) || p.i - q.i).slice(0, n).map((y) => y.x);
}
export const CATEGORIES = ['Events', 'Food & Drink', 'Outdoors', 'Culture', 'Nightlife', 'City Guide'];
export const catSlug = (c: string) => c.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
