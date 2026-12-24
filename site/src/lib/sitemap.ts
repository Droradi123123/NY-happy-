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
import { allGuides } from './guides';
import { guideTable } from './guideTables';
import { SITE } from './seo';
import { barIndexable, barGoogle, pathIndexable, keptNear, partyIndexable, partyGoogle, venueIndexable, venueGoogle } from './indexScope';
import { attractions, attractionCategories } from './attractions';
import { DAY_PAGES, BOROUGH_PAGES, GAME_PAGES, daySlugOf, OBSERVED, bingo, games } from './activities';


import { googleFocus } from './googleFocus';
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
let cache: Promise<[string, string | null][]> | null = null;
let skipGoogle: Set<string> | null = null;
/** every indexable page (sitemap-full.xml: Bing, IndexNow, the live check) */
export function sitemapRows(): Promise<[string, string | null][]> {
  cache ??= (async () => {
    const bars = await allBars();
    const lists = await listPages();
    const { parties, venuePages } = await partyData();
    const plists = await partyLists();
    // a published guide is listed only when its table has enough rows to be worth indexing (same rule as the page)
    const guides = [];
    for (const g of (await allGuides()).filter((g) => g.status === 'published')) {
      const t = g.table ? await guideTable(g.table) : null;
      if (!g.table || (t && t.rows.length >= (g.minRows ?? 3))) guides.push(g);
    }
    // "near" pages: landmarks only (lib/indexScope.ts); a station page sharing a landmark's slug is the landmark's
    const near = new Set((await landmarks()).map((l) => l.slug));
    // and the station pages that already had Google impressions (still built)
    const built = new Set((await stations()).map((s) => s.slug));
    for (const s of keptNear()) if (built.has(s)) near.add(s);
    // a list's lastmod is a real date: the newest read among the bars or parties on it
    const newest = (ds: (string | null | undefined)[]) => (ds.filter(Boolean) as string[]).sort().pop()?.slice(0, 10) ?? null;
    const rows: [string, string | null][] = [
      ['/', null], ['/happy-hours', newest(bars.map((b) => b.checked))], ['/nyc-happy-hour-index', null], ['/nyc-nye-price-index', newest(parties.filter((p) => p.themes.includes('nye')).map((p) => p.last_checked))], ['/happy-hours/now', null], ['/happy-hours/neighborhoods', null], ['/parties', newest(parties.map((p) => p.last_checked))], ['/map', null], ['/map/happy-hours', null], ['/map/parties', null], ['/about', null], ['/editorial-policy', null], ['/press', null], ['/contact', null], ['/image-credits', null], ['/privacy', null], ['/accessibility', null],
      ...(parties.some((p) => p.themes.includes('halloween')) || (await holidayRecaps()).some((r) => r.theme === 'halloween' && r.nights >= 20) ? [['/parties/halloween', null] as [string, null]] : []),
      ...(await halloweenPages()).built.filter((b) => b.indexable).map((b) => [`/parties/halloween/${b.page.slug}`, null] as [string, null]),
      ...lists.map((l) => [`/happy-hours/${l.slug}`, newest(l.bars.map((b) => b.checked))] as [string, string | null]),
      ...[...near].map((s) => [`/happy-hours/near/${s}`, null] as [string, null]),
      ...bars.filter(barIndexable).map((b) => [`/bars/${b.slug}`, b.checked?.slice(0, 10) ?? null] as [string, string | null]),
      ...parties.filter(partyIndexable).map((p) => [`/parties/${p.slug}`, p.last_checked?.slice(0, 10) ?? null] as [string, string | null]),
      ['/parties/genres', null], ['/parties/calendar', null],
      // Dec 18: happy hours on now, by neighborhood (lib/hhNow.ts); they change by the minute, so no lastmod
      ...(await nowHoods()).map((h) => [`/happy-hours/now/${h.slug}`, null] as [string, null]),
      ...[...(await people()).artists, ...(await people()).promoters].filter((x) => x.indexable).map((x) => [x.path, null] as [string, null]),
      ...(await venueBars()).filter((x) => x.indexable).map((x) => [`/parties/venue/${x.venue.id}/bars`, x.bars.map((i) => i.b.checked).filter(Boolean).sort().pop()?.slice(0, 10) ?? null] as [string, string | null]),
      ...(await datePages()).filter((d) => d.indexable).map((d) => [`/parties/date/${d.date}`, newest(d.parties.map((p) => p.last_checked))] as [string, string | null]),
      ...plists.filter((l) => l.indexable).map((l) => [`/parties/${l.slug}`, newest(l.parties.map((p) => p.last_checked))] as [string, string | null]),
      ...(guides.length ? [['/blog', guides.map((g) => g.updated).sort().pop()!] as [string, string]] : []),
      ...guides.map((g) => [`/blog/${g.slug}`, g.updated] as [string, string]),
      // the magazine (lib/magazine.ts): only articles live this build
      ...(magArticles().length ? [['/magazine', magArticles()[0].updated] as [string, string]] : []),
      ...magArticles().map((m) => [magPath(m), m.updated] as [string, string]),
      ...venuePages.filter((v) => venueIndexable(v.id, parties.filter((p) => p.venue_id === v.id).length)).map((v) => [`/parties/venue/${v.id}`, newest(parties.filter((p) => p.venue_id === v.id).map((p) => p.last_checked))] as [string, string | null]),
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
    // the pages Google alone is asked to skip (lib/indexScope.ts, Google core)
    skipGoogle = new Set([
      ...(await nowHoods()).map((h) => `/happy-hours/now/${h.slug}`),
      ...bars.filter((b) => barIndexable(b) && !barGoogle(b)).map((b) => `/bars/${b.slug}`),
      ...parties.filter((p) => partyIndexable(p) && !partyGoogle(p)).map((p) => `/parties/${p.slug}`),
      ...venuePages.filter((v) => { const n = parties.filter((p) => p.venue_id === v.id).length; return venueIndexable(v.id, n) && !venueGoogle(v.id, n); }).map((v) => `/parties/venue/${v.id}`),
      ...plists.filter((l) => l.indexable && !l.google).map((l) => `/parties/${l.slug}`),
      ...(await datePages()).filter((d) => d.indexable && !d.google).map((d) => `/parties/date/${d.date}`),
    ]);
    return rows.filter(([u]) => pathIndexable(u));
  })();
  return cache;
}
/**
 * Dec 21, 2026 (owner asked for more pages in Google): the Google core comes back next to the short focus list.
 * Since the Dec 3 cut to ~140 pages, Google's indexed count fell from 228 to 145 while impressions stayed at 2 to 4 a
 * day, so the cut bought nothing. HappyTLV, indexed widely, gives Google every page that passes its quality rules.
 * So Google again sees every indexable page that passes the per-type Google rules (lib/indexScope.ts: strong bar
 * deals, written-up nights in the next 14 days, clubs with 3+ nights, lists and date pages above their bar) and
 * every published guide. Attractions keep the focus list's choice. Measure: Search Console indexed count and
 * impressions two and four weeks on.
 */
export async function googleCoreRows(): Promise<string[]> {
  const rows = await sitemapRows();
  return rows.map(([u]) => u).filter((u) => !skipGoogle!.has(u) && !u.startsWith('/attractions/'));
}
/** the pages Google is asked to index (sitemap.xml and the per-type sitemaps, submitted in Search Console) */
export async function googleRows(): Promise<[string, string | null][]> {
  const rows = await sitemapRows();
  const focus = await googleFocus();
  const core = new Set(await googleCoreRows());
  return rows.filter(([u]) => focus.has(u) || core.has(u));
}
export const urlset = (rows: [string, string | null][]) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows
  .map(([u, m]) => `<url><loc>${SITE}${u}</loc>${m ? `<lastmod>${m}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>`;
