/*
 * FROZEN 2027-01-02 until 2027-02-27: Google re-reads this site too slowly to see a change sooner; eight rule
 * changes in eight weeks were never read. Do not edit these rules before that date; return rule: when 30% of a
 * 100-page core sample is indexed, re-open party nights within 14 days, then more.
 */
/**
 * Which pages ask search engines to index them (Oct 27, 2026). Google began dropping pages site-wide
 * on Oct 25 (an index sample fell from 51 of 107 to 14 of 108 in two days, with no technical fault), so
 * only pages with something of their own stay in the index and the sitemaps. The rest are still built
 * and linked as before, with "noindex, follow". Reversible: loosen the rules here.
 * - a bar: only with a deal on file (prices, a discount or 2-for-1), not with times alone
 * - "happy hour near": landmarks only; the subway-station pages repeat the neighborhood lists
 * - maps, bars with games, image credits, accessibility: little text of their own
 * Oct 29: a page that already had Google impressions stays indexed whatever the rule says
 * (src/data/search-kept.json, and src/data/proof.json from the daily export): it ranks, so taking it
 * out of Google loses what it earned.
 */
import type { Bar, Party } from './data';
import kept from '../data/search-kept.json';
import proof from '../data/proof.json';
// the Oct 29 list, plus every page the daily export (scripts/analytics-export.mjs) has seen in Google, plus
// (Oct 31) every page people opened twice or more in the last 28 days: 76% of visits come from ChatGPT,
// whose search leans on Bing's index, so a page people land on stays indexable wherever they came from
const VISITED = Object.entries((proof as { pages?: Record<string, { views28?: number }> }).pages ?? {}).filter(([, v]) => (v.views28 ?? 0) >= 2).map(([p]) => p);
const KEPT = new Set([...kept.paths, ...(proof.everInSearch ?? []), ...VISITED]);
/*
 * Index focus (Oct 31, 2026, approved by the owner): Google indexed 9 of a 121-page sample (index check,
 * Oct 31); it rates the whole site on the pages it sees, so a page without impressions or visits stays
 * indexable only when it has something of its own. The rest are built and linked as before, "noindex, follow".
 */
const fresh = (iso: string | null | undefined, days: number) => !!iso && Date.parse(iso) >= Date.now() - days * 864e5;
/** a bar: a priced deal of two or more items, read on its own site in the last 30 days, not contradicted by a
 * re-check, at a known address */
const barStrong = (b: Bar) => b.dealKnown && !b.doubt && b.cheapestDrink !== null && b.offers.length >= 2 && !!b.address && fresh(b.checked, 30);
export const barIndexable = (b: Bar) => KEPT.has(`/bars/${b.slug}`) || barStrong(b);
/*
 * Two audiences (Nov 10, 2026). 77% of visits come from ChatGPT search, which lands on single party pages (about
 * 1,780 visits and 1,420 ticket clicks in 28 days), date pages and lists, and an assistant leaves out a page that
 * says "noindex". The 30-day window below was set for Google and hid 141 written-up nights from every engine,
 * most of New Year's Eve among them. So: every written-up night, every club with a night coming up, every list
 * and date page with 3 nights is indexable; Google alone keeps its narrower scope (googleFocus.ts:
 * <meta name="googlebot" content="noindex, follow"> and out of sitemap.xml).
 */
/** a party night: written up (our own copy) */
export const partyIndexable = (p: Party) => KEPT.has(`/parties/${p.slug}`) || !!p.copy?.about;
/** a club: at least one upcoming night */
export const venueIndexable = (id: string, upcoming: number) => KEPT.has(`/parties/venue/${id}`) || upcoming >= 1;
export const nearIndexable = (kind: string, slug = '') => kind === 'landmark' || KEPT.has(`/happy-hours/near/${slug}`);
/** the page already had Google impressions, or visits from any source (all-engines rules only; Google: pathSeen) */
export const pathKept = (path: string) => KEPT.has(path);
export const keptNear = () => [...KEPT].filter((p) => p.startsWith('/happy-hours/near/')).map((p) => p.slice('/happy-hours/near/'.length));
/*
 * Google's own scope (Jan 2, 2027). Two signals, kept apart: KEPT (above) also counts visits from any source and
 * decides the all-engines rules (Bing, ChatGPT search); SEEN is only the pages Google itself has shown, and it alone
 * decides what Google is asked to index. Before this, ChatGPT visits put empty clubs and far-off nights in Google's
 * sitemap. The per-path rules, and the one list both sitemap.xml and the googlebot meta read, are in googleFocus.ts.
 */
const SEEN = new Set<string>([...kept.paths, ...(proof.everInSearch ?? [])]);
/** Google itself has shown this page in its results at least once */
export const pathSeen = (path: string) => SEEN.has(path);
/** a bar Google sees: a strong deal (3+ priced items, read in 30 days) that also offers food, a weekend or late window, or a drink at $7 or less */
export const barGoogle = (b: Bar) => pathSeen(`/bars/${b.slug}`) || (barStrong(b) && b.offers.length >= 3 && (b.hasFood || b.weekend || b.late || (b.cheapestDrink ?? 99) <= 7));
/** a party night Google sees: only one it has already shown, so a night never changes state during its life */
export const partyGoogle = (p: Party) => pathSeen(`/parties/${p.slug}`);
/** a club Google sees: at least one upcoming night */
export const venueGoogle = (id: string, upcoming: number) => pathSeen(`/parties/venue/${id}`) || upcoming >= 1;
/** an artist or a promoter Google sees: three or more upcoming nights */
export const personGoogle = (path: string, upcoming: number) => pathSeen(path) || upcoming >= 3;
const FIXED = new Set(['/map', '/map/happy-hours', '/map/parties', '/image-credits', '/accessibility', '/bars-with-games']);
export const pathIndexable = (path: string) => !FIXED.has(path) && !path.startsWith('/bars-with-games/');
