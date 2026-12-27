/**
 * Google focus (Nov 14, 2026, approved by the owner). Search Console: Google showed the site ~1,000 times a day
 * from Oct 16 to Oct 24, then ~3 a day from Oct 25 on, and has barely crawled since (an index sample: 11 of 115
 * pages indexed, most last crawled Oct 15-20). It rates a new domain on the average page it sees, and it saw
 * ~1,150 mostly templated pages with no links in. So Google alone is now shown a short list: every page that
 * already earned Google impressions (it keeps what it earned), the hubs and data pages, the holiday lists Google
 * is asked for, and the best-known attractions. Every other page stays indexable for Bing, IndexNow and ChatGPT
 * search (sitemap-full.xml) and gets <meta name="googlebot" content="noindex, follow">. Reversible: widen CORE or
 * ATTRACTIONS, or return true.
 */
import kept from '../data/search-kept.json';
import proof from '../data/proof.json';
import { partyLists } from './partyLists';
import { attractions } from './attractions';

/**
 * Dec 3, 2026 (owner approved): the list is cut to the strongest pages. Of 502 pages, 361 (72%) had no visit in 28
 * days and Google indexed 16 of 110 sampled, so the average page Google judged the site on was a page nobody opened.
 * Kept: the Oct 29 list (the pages with the most impressions during Google's first look) and every page with an
 * impression in the rolling Search Console window (proof.search, refreshed by analytics-export). Dropped: pages
 * Google showed once and never again (everInSearch alone). They stay up and open to Bing and ChatGPT.
 */
const recent = Object.keys(((proof as { search?: Record<string, unknown> }).search) ?? {});
const IN_GOOGLE = new Set<string>([...kept.paths, ...recent]);

const CORE = [
  '/', '/happy-hours', '/parties', '/attractions', '/blog', '/magazine', '/trivia', '/press', '/about', '/editorial-policy',
  '/nyc-happy-hour-index', '/nyc-nye-price-index', '/happy-hours/neighborhoods', '/happy-hours/now',
  '/happy-hours/manhattan', '/happy-hours/brooklyn', '/happy-hours/queens', '/happy-hours/cheap-drinks', '/happy-hours/rooftop',
  '/parties/calendar', '/parties/tonight', '/parties/this-weekend', '/parties/halloween', '/parties/new-years-eve', '/parties/thanksgiving-eve', '/blog/whats-open-on-thanksgiving-nyc', '/blog/whats-open-on-christmas-nyc', '/blog/whats-open-on-new-years-day-nyc',
  '/blog/things-to-do-in-nyc-in-january', '/blog/things-to-do-in-nyc-in-february', '/blog/mlk-weekend-nyc',
];
/** the attractions people search for by name (Dec 3: the 15 best known, each with stated hours and admission; the
 *  other attractions and the category pages stay up for Bing and ChatGPT until Google has indexed these) */
const ATTRACTIONS = ['statue-of-liberty', 'empire-state-building', 'top-of-the-rock', 'edge', 'summit-one-vanderbilt', 'one-world-observatory',
  'met-museum', 'moma', 'amnh', 'nine-eleven-museum', 'intrepid', 'guggenheim', 'bronx-zoo', 'rockefeller-center-christmas-tree', 'rink-at-rockefeller-center',
  'harry-potter-new-york']; // Dec 27: searched while the HBO series is on, and the magazine's Harry Potter pages lead to it

import { magArticles, magPath } from './magazine';
let focus: Promise<Set<string>> | null = null;
export function googleFocus(): Promise<Set<string>> {
  focus ??= (async () => {
    const s = new Set<string>([...IN_GOOGLE, ...CORE]);
    // the holiday hubs and their slices that clear Google's bar (PartyList.google)
    for (const l of await partyLists()) if (l.kind === 'holiday' && l.google) s.add(`/parties/${l.slug}`);
    const live = new Set(attractions().map((a) => a.id));
    for (const id of ATTRACTIONS) if (live.has(id)) s.add(`/attractions/${id}`);
    // the magazine: every live article (lib/magazine.ts)
    for (const m of magArticles()) s.add(magPath(m));
    return s;
  })();
  return focus;
}
/** Google is asked to index this path: the focus list, plus (Dec 21) the Google core rows of lib/sitemap.ts */
let wide: Promise<Set<string>> | null = null;
export const inGoogleFocus = async (path: string) => {
  wide ??= (async () => new Set([...(await googleFocus()), ...(await (await import('./sitemap')).googleCoreRows())]))();
  return (await wide).has(path);
};
