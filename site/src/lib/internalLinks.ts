/**
 * Which page links to which guide, article or list (Jan 2, 2027). Until then no happy-hour list, "near" page or party
 * page linked to a guide, although the guides hold the best search evidence of the site. The pairs below are chosen by
 * hand, only where the guide really answers the next question of that page's reader. Every link is checked against
 * the build: a guide that is not built or not open to Google, and an article out of season, is left out.
 */
import { allGuides } from './guides';
import { inGoogleFocus } from './googleFocus';
import { magArticles, magPath } from './magazine';
import { GUIDE_LABEL, timely, TIMELY } from './linkText';

export interface PageLink { href: string; label: string }

/** the guides people search for and open most (Search Console, Bing and visits up to Jan 2, 2027), strongest first */
export const TOP_GUIDES = ['18-plus-clubs-nyc', 'what-time-do-bars-close-in-nyc', 'drinking-age-in-nyc', 'west-village-bar-crawl'];

/** the first `n` of these guides (slugs of /blog/) that this build publishes and Google may index, in order */
export async function guideLinks(slugs: string[], n = slugs.length): Promise<PageLink[]> {
  const all = new Map((await allGuides()).filter((g) => g.status === 'published').map((g) => [g.slug, g]));
  const out: PageLink[] = [];
  for (const s of new Set(slugs)) {
    const g = all.get(s);
    if (out.length < n && g && (await inGoogleFocus(`/blog/${s}`))) out.push({ href: `/blog/${s}`, label: GUIDE_LABEL[s] ?? (s.endsWith('-bar-crawl') ? g.short.replace(/(?<!bar) crawl$/, ' bar crawl') : g.short) });
  }
  return out;
}
/** magazine articles by slug: only live ones that are still in season */
export const articleLinks = (slugs: string[]): PageLink[] => slugs.flatMap((s) => {
  const a = magArticles().find((m) => m.slug === s);
  return a && timely(a.timely_until) ? [{ href: magPath(a), label: a.title.split(':')[0] }] : [];
});

const WEEKS = ['nyc-broadway-week-winter-2027', 'nyc-restaurant-week-winter-2027'];
const GENERAL = ['what-time-do-bars-close-in-nyc', 'how-much-to-tip-at-a-bar-in-nyc', 'best-happy-hours-in-nyc'];
const WEEKEND = ['best-weekend-happy-hours-nyc'];
const patricks = timely(TIMELY.patricks) ? ['st-patricks-day-nyc'] : [];
/** guides that match a /happy-hours/<slug> list, next to its own bar crawl and nightlife guide */
const LIST_GUIDES: Record<string, string[]> = {
  'cheap-drinks': ['cheapest-happy-hours-nyc', 'how-much-does-a-night-out-cost-in-nyc'], 'cheap-beer': ['cheapest-happy-hours-nyc', 'how-much-does-a-night-out-cost-in-nyc'],
  '2-for-1': ['margarita-happy-hour-nyc', 'is-happy-hour-legal-in-new-york'], cocktails: ['margarita-happy-hour-nyc'], wine: ['cheap-date-night-nyc'],
  oysters: ['dollar-oysters-nyc'], food: ['cheap-happy-hour-food-nyc', 'wings-happy-hour-nyc'], 'late-night': ['reverse-happy-hour-nyc'], 'all-day': ['early-happy-hours-nyc'],
  weekend: WEEKEND, saturday: WEEKEND, sunday: WEEKEND, tuesday: ['taco-tuesday-nyc', 'trivia-happy-hour-nyc'], wednesday: patricks,
  'sports-bars': ['where-to-watch-football-nyc', 'wings-happy-hour-nyc'], pubs: [...patricks, 'where-to-watch-football-nyc', 'wings-happy-hour-nyc'],
  outdoor: ['can-you-drink-in-public-in-nyc'], rooftop: ['can-you-drink-in-public-in-nyc', 'birthday-bars-nyc'],
  manhattan: ['best-happy-hours-in-nyc', 'birthday-bars-nyc'], brooklyn: ['best-happy-hours-in-nyc', 'birthday-bars-nyc'],
  'times-square': ['pre-theater-drinks-times-square'], 'hells-kitchen': ['pre-theater-drinks-times-square'], koreatown: ['bars-near-madison-square-garden'],
  midtown: ['after-work-drinks-grand-central-penn-station'], 'murray-hill': ['after-work-drinks-grand-central-penn-station'],
  'greenwich-village': ['happy-hours-near-nyu'],
};
/** the guides of a /happy-hours/<slug> page: its own crawl, the guides on its subject, then the questions every bar-goer asks */
export const listGuides = async (slug: string): Promise<PageLink[]> => [
  ...(slug === 'times-square' ? articleLinks(WEEKS) : []),
  ...(await guideLinks([`${slug}-bar-crawl`, ...(LIST_GUIDES[slug] ?? []), ...GENERAL], 4)),
];

/** guides and articles for a /happy-hours/near/<slug> page */
const NEAR_GUIDES: Record<string, string[]> = {
  'penn-station-msg': ['bars-near-madison-square-garden', 'after-work-drinks-grand-central-penn-station'], 'grand-central': ['after-work-drinks-grand-central-penn-station'],
  'times-square': ['pre-theater-drinks-times-square'], 'broadway-theater-district': ['pre-theater-drinks-times-square'],
  'empire-state-building': ['koreatown-bar-crawl'],
};
/** `hood`: the neighborhood most of the page's bars are in */
export const nearGuides = async (slug: string, hood: string | null): Promise<PageLink[]> => [
  ...(['times-square', 'broadway-theater-district'].includes(slug) ? articleLinks(WEEKS) : []),
  ...(await guideLinks([...(NEAR_GUIDES[slug] ?? []), ...(hood ? [`${hood}-bar-crawl`] : []), ...(hood === 'greenwich-village' ? ['happy-hours-near-nyu'] : []), 'what-time-do-bars-close-in-nyc'], 3)),
];
/** a page that competes with another of ours for one search links to the page that should win, with the search as the text */
export const NEAR_OWNER: Record<string, PageLink> = {
  '47th-50th-streets-rockefeller-center-b-d-f-m': { href: '/happy-hours/near/rockefeller-center', label: 'Happy hour near Rockefeller Center' },
  'wtc-cortlandt-1': { href: '/happy-hours/near/world-trade-center', label: 'Happy hour near the World Trade Center' },
  '34th-street-hudson-yards-7': { href: '/happy-hours/near/hudson-yards', label: 'Happy hour near Hudson Yards' },
};
