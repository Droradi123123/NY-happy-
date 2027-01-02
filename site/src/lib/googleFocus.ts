/*
 * FROZEN 2027-01-02 until 2027-02-27: Google re-reads this site too slowly to see a change sooner; eight rule
 * changes in eight weeks were never read. Do not edit these rules before that date; return rule: when 30% of a
 * 100-page core sample is indexed, re-open party nights within 14 days, then more.
 */
/**
 * Google's scope, in one place: sitemap.xml (lib/sitemap.ts googleRows) and the googlebot meta (layouts/Base.astro)
 * both read `googleScope()`, so they cannot disagree. It is every indexable page (sitemapRows) minus the pages held
 * below. Held means <meta name="googlebot" content="noindex, follow"> and out of sitemap.xml; the page stays up and
 * open to Bing, IndexNow and the AI assistants (sitemap-full.xml), which bring the traffic.
 *
 * A page Google has already shown (pathSeen) is never held. Otherwise (Jan 2, 2027):
 *   bars                 a strong deal (barGoogle)
 *   party nights         held
 *   clubs                1+ upcoming night; "bars near <club>" held
 *   artists, promoters   3+ upcoming nights
 *   party lists          20+ nights, or a holiday or dated hub (PartyList.google); slices and date pages held
 *   happy-hour lists     open, except the days of the week and "on now in <neighborhood>"
 *   near pages           landmarks
 *   guides               open, except HELD_GUIDES
 *   attractions          the /attractions hub only
 *   magazine, trivia, games, hubs, home, utility pages: open
 */
import { allBars, partyData, landmarks } from './data';
import { barGoogle, partyGoogle, venueGoogle, pathSeen } from './indexScope';
import { partyLists, datePages } from './partyLists';
import { people } from './people';
import { nowHoods } from './hhNow';
import { venueBars } from './venueBars';
import { sitemapRows } from './sitemap';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
/** templated guides that repeat the weekday lists */
const HELD_GUIDES = [...['monday', 'tuesday', 'wednesday', 'thursday', 'sunday'].map((d) => `/blog/things-to-do-in-nyc-on-a-${d}-night`), '/blog/best-weekend-happy-hours-nyc'];

let scope: Promise<Set<string>> | null = null;
/** the pages Google is asked to index */
export function googleScope(): Promise<Set<string>> {
  scope ??= (async () => {
    const { parties, venuePages } = await partyData();
    const upcoming = parties.reduce((m, p) => m.set(p.venue_id, (m.get(p.venue_id) ?? 0) + 1), new Map<string, number>());
    const { artists, promoters } = await people();
    const landmark = new Set((await landmarks()).map((l) => l.slug));
    const held = new Set<string>([
      ...(await allBars()).filter((b) => !barGoogle(b)).map((b) => `/bars/${b.slug}`),
      ...parties.filter((p) => !partyGoogle(p)).map((p) => `/parties/${p.slug}`),
      ...venuePages.filter((v) => !venueGoogle(v.id, upcoming.get(v.id) ?? 0)).map((v) => `/parties/venue/${v.id}`),
      ...(await venueBars()).map((x) => `/parties/venue/${x.venue.id}/bars`),
      ...[...artists, ...promoters].filter((x) => !x.google).map((x) => x.path),
      ...(await partyLists()).filter((l) => !l.google).map((l) => `/parties/${l.slug}`),
      ...(await datePages()).map((d) => `/parties/date/${d.date}`),
      ...DAYS.map((d) => `/happy-hours/${d}`),
      ...(await nowHoods()).map((h) => `/happy-hours/now/${h.slug}`),
      ...HELD_GUIDES,
    ]);
    const NEAR = '/happy-hours/near/';
    const open = (u: string) => pathSeen(u) || !(held.has(u) || u.startsWith('/attractions/') || (u.startsWith(NEAR) && !landmark.has(u.slice(NEAR.length))));
    return new Set((await sitemapRows()).map(([u]) => u).filter(open));
  })();
  return scope;
}
/** Google is asked to index this path */
export const inGoogleFocus = async (path: string) => (await googleScope()).has(path);
