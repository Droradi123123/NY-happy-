/**
 * Every indexable URL, built from the data (never from routes) with the same thresholds the pages use,
 * tagged with its page type so each type can have its own sitemap (Search Console then reports index
 * coverage per type: bars, parties, lists, guides, other).
 */
import { people } from './people';
import { allBars, partyData, landmarks, stations, holidayRecaps } from './data';
import { listPages } from './lists';
import { partyLists, datePages } from './partyLists';
import { nowHoods } from './hhNow';
import { venueBars } from './venueBars';
import { halloweenPages } from './halloween';
import { allGuides, guideThin } from './guides';
import { guideTable } from './guideTables';
import { SITE } from './seo';
import { barIndexable, pathIndexable, keptNear, partyIndexable, venueIndexable } from './indexScope';
import { attractions, attractionCategories } from './attractions';
import { DAY_PAGES, BOROUGH_PAGES, GAME_PAGES, daySlugOf, OBSERVED, bingo, games } from './activities';


import { googleScope } from './googleFocus';
import { magArticles, magPath } from './magazine';
export type SitemapType = 'bars' | 'parties' | 'lists' | 'guides' | 'other';
export const SITEMAP_TYPES: SitemapType[] = ['bars', 'parties', 'lists', 'guides', 'other'];
export function sitemapType(u: string): SitemapType {
  if (u.startsWith('/bars/')) return 'bars';
  if (u.startsWith('/parties')) return 'parties';
  if (u.startsWith('/happy-hours') || u.startsWith('/trivia') || u.startsWith('/music-bingo') || u.startsWith('/bars-with-games')) return 'lists';
  if (u.startsWith('/blog') || u.startsWith('/magazine')) return 'guides';
  return 'other';
}
/**
 * [path, lastmod, data read]. lastmod is the day the page's main content last changed, from a field that says so: when a
 * night's copy was written, a guide's or article's hand-set date, when the trivia and attraction records were edited.
 * A bar, a list, a club or a computed guide has no such field (its date is when we last re-read the source, which
 * moves when nothing changed), so it has none (Jan 2, 2027: a third of Google's sitemap claimed "changed today").
 * The third value is that read date: it only tells IndexNow what to resend (/data/refreshed.json), never a sitemap.
 */
export type Row = [string, string | null, (string | null)?];
let cache: Promise<Row[]> | null = null;
/** every indexable page (sitemap-full.xml: Bing, IndexNow, the live check) */
export function sitemapRows(): Promise<Row[]> {
  cache ??= (async () => {
    const bars = await allBars();
    const lists = await listPages();
    const { parties, venuePages } = await partyData();
    const plists = await partyLists();
    // a published guide is listed only when its table has enough rows to be worth indexing (same rule as the page)
    const guides = [];
    for (const g of (await allGuides()).filter((g) => g.status === 'published')) {
      const t = g.table ? await guideTable(g.table) : null;
      if (!guideThin(g, t?.rows.length ?? 0)) guides.push(g);
    }
    // "near" pages: landmarks only (lib/indexScope.ts); a station page sharing a landmark's slug is the landmark's
    const near = new Set((await landmarks()).map((l) => l.slug));
    // and the station pages that already had Google impressions (still built)
    const built = new Set((await stations()).map((s) => s.slug));
    for (const s of keptNear()) if (built.has(s)) near.add(s);
    // a list's data date: the newest read among the bars or parties on it
    const newest = (ds: (string | null | undefined)[]) => (ds.filter(Boolean) as string[]).sort().pop()?.slice(0, 10) ?? null;
    const rows: Row[] = [
      ['/', null], ['/happy-hours', null, newest(bars.map((b) => b.checked))], ['/nyc-happy-hour-index', null], ['/nyc-nye-price-index', null, newest(parties.filter((p) => p.themes.includes('nye')).map((p) => p.last_checked))], ['/happy-hours/now', null], ['/happy-hours/neighborhoods', null], ['/parties', null, newest(parties.map((p) => p.last_checked))], ['/map', null], ['/map/happy-hours', null], ['/map/parties', null], ['/about', null], ['/editorial-policy', null], ['/press', null], ['/contact', null], ['/image-credits', null], ['/privacy', null], ['/accessibility', null],
      ...(parties.some((p) => p.themes.includes('halloween')) || (await holidayRecaps()).some((r) => r.theme === 'halloween' && r.nights >= 20) ? [['/parties/halloween', null] as [string, null]] : []),
      ...(await halloweenPages()).built.filter((b) => b.indexable).map((b) => [`/parties/halloween/${b.page.slug}`, null] as [string, null]),
      ...lists.map((l) => [`/happy-hours/${l.slug}`, null, newest(l.bars.map((b) => b.checked))] as Row),
      ...[...near].map((s) => [`/happy-hours/near/${s}`, null] as [string, null]),
      ...bars.filter(barIndexable).map((b) => [`/bars/${b.slug}`, null, b.checked?.slice(0, 10) ?? null] as Row),
      ...parties.filter(partyIndexable).map((p) => [`/parties/${p.slug}`, p.copy?.written_at?.slice(0, 10) ?? null, p.last_checked?.slice(0, 10) ?? null] as Row),
      ['/parties/genres', null], ['/parties/calendar', null],
      // Dec 18: happy hours on now, by neighborhood (lib/hhNow.ts); they change by the minute, so no lastmod
      ...(await nowHoods()).map((h) => [`/happy-hours/now/${h.slug}`, null] as [string, null]),
      ...[...(await people()).artists, ...(await people()).promoters].filter((x) => x.indexable).map((x) => [x.path, null] as [string, null]),
      ...(await venueBars()).filter((x) => x.indexable).map((x) => [`/parties/venue/${x.venue.id}/bars`, null, newest(x.bars.map((i) => i.b.checked))] as Row),
      ...(await datePages()).filter((d) => d.indexable).map((d) => [`/parties/date/${d.date}`, null, newest(d.parties.map((p) => p.last_checked))] as Row),
      ...plists.filter((l) => l.indexable).map((l) => [`/parties/${l.slug}`, null, newest(l.parties.map((p) => p.last_checked))] as Row),
      ...(guides.length ? [['/blog', newest(guides.map((g) => (g.computed ? g.published : g.updated))), newest(guides.map((g) => g.updated))] as Row] : []),
      ...guides.map((g) => [`/blog/${g.slug}`, g.computed ? null : g.updated, g.updated] as Row),
      // the magazine (lib/magazine.ts): only articles live this build
      ...(magArticles().length ? [['/magazine', newest(magArticles().map((m) => m.updated))] as [string, string]] : []),
      ...magArticles().map((m) => [magPath(m), m.updated] as [string, string]),
      ...venuePages.filter((v) => venueIndexable(v.id, parties.filter((p) => p.venue_id === v.id).length)).map((v) => [`/parties/venue/${v.id}`, null, newest(parties.filter((p) => p.venue_id === v.id).map((p) => p.last_checked))] as Row),
      // trivia, music bingo and games: lastmod is the date the listings were read
      ['/trivia', OBSERVED], ...DAY_PAGES.map((d) => [`/trivia/${daySlugOf(d)}`, OBSERVED] as [string, string]),
      ...BOROUGH_PAGES.map(([slug]) => [`/trivia/${slug}`, OBSERVED] as [string, string]),
      ...(bingo.length ? [['/music-bingo', OBSERVED] as [string, string]] : []),
      ...(games.length ? [['/bars-with-games', OBSERVED] as [string, string], ...GAME_PAGES.map((g) => [`/bars-with-games/${g.slug}`, OBSERVED] as [string, string])] : []),
    ];
    // attractions (lib/attractions.ts): only pages this build renders
    const att = attractions();
    if (att.length) {
      const newest = att.reduce((m, a) => (a.verified_at > m ? a.verified_at : m), '');
      rows.push(['/attractions', newest], ...attractionCategories().map((c) => [`/attractions/${c.slug}`, c.items.reduce((m, a) => (a.verified_at > m ? a.verified_at : m), '')] as [string, string]), ...att.map((a) => [a.path, a.verified_at] as [string, string]));
    }
    return rows.filter(([u]) => pathIndexable(u));
  })();
  return cache;
}
/** the pages Google is asked to index (lib/googleFocus.ts): sitemap.xml and the per-type sitemaps in Search Console */
export async function googleRows(): Promise<Row[]> {
  const scope = await googleScope();
  return (await sitemapRows()).filter(([u]) => scope.has(u));
}
export const urlset = (rows: Row[]) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows
  .map(([u, m]) => `<url><loc>${SITE}${u}</loc>${m ? `<lastmod>${m}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>`;
