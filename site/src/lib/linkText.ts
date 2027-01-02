/** Link texts and seasons shared by lib/guides.ts and lib/internalLinks.ts (no imports from either: no cycle). */
const todayNy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
/** still worth linking: no end date, or the end date is today or later in New York */
export const timely = (until: string | null | undefined) => !until || until >= todayNy();
export const TIMELY = { weeks: '2027-02-11', patricks: '2027-03-17' };
/** the search each guide answers, as the link text (else the guide's short name) */
export const GUIDE_LABEL: Record<string, string> = {
  '18-plus-clubs-nyc': '18+ clubs in NYC', 'what-time-do-bars-close-in-nyc': 'What time do bars close in NYC?', 'drinking-age-in-nyc': 'Drinking age in NYC',
  'how-much-to-tip-at-a-bar-in-nyc': 'How much to tip at a bar in NYC', 'best-happy-hours-in-nyc': 'Best happy hours in NYC', 'can-you-drink-in-public-in-nyc': 'Can you drink in public in NYC?',
  'cheapest-happy-hours-nyc': 'Cheapest happy hours in NYC', 'how-much-does-a-night-out-cost-in-nyc': 'How much a night out costs in NYC', 'pre-theater-drinks-times-square': 'Pre-theater drinks near Times Square',
  'bars-near-madison-square-garden': 'Bars near Madison Square Garden', 'after-work-drinks-grand-central-penn-station': 'After-work drinks near Grand Central and Penn Station',
  'st-patricks-day-nyc': "St. Patrick's Day in NYC", 'happy-hours-near-nyu': 'Happy hours near NYU', 'is-happy-hour-legal-in-new-york': 'Is happy hour legal in New York?', 'birthday-bars-nyc': 'Birthday bars in NYC',
  'where-to-watch-football-nyc': 'Where to watch football in NYC',
};
const g = (slug: string): [string, string] => [GUIDE_LABEL[slug], `/blog/${slug}`];
const weeks: [string, string][] = timely(TIMELY.weeks) ? [['NYC Broadway Week 2027', '/magazine/nyc-broadway-week-winter-2027'], ['NYC Restaurant Week winter 2027', '/magazine/nyc-restaurant-week-winter-2027']] : [];
const patricks: [string, string][] = timely(TIMELY.patricks) ? [g('st-patricks-day-nyc')] : [];
/** links added to a guide's "Keep looking" row, first in the row (allGuides drops any whose page this build lacks) */
export const EXTRA_RELATED: Record<string, [string, string][]> = {
  'drinking-age-in-nyc': [g('18-plus-clubs-nyc'), g('can-you-drink-in-public-in-nyc')],
  'what-time-do-bars-close-in-nyc': [g('can-you-drink-in-public-in-nyc'), g('how-much-does-a-night-out-cost-in-nyc')],
  'how-much-to-tip-at-a-bar-in-nyc': [g('how-much-does-a-night-out-cost-in-nyc'), g('best-happy-hours-in-nyc')],
  'best-clubs-in-nyc': [g('18-plus-clubs-nyc')], 'nyc-nightlife-guide': [g('18-plus-clubs-nyc')],
  'pre-theater-drinks-times-square': [...weeks, ['Happy hour in Times Square', '/happy-hours/times-square']],
  'things-to-do-in-nyc-in-january': weeks, 'things-to-do-in-nyc-in-february': [...weeks, ...patricks],
  'best-happy-hours-in-nyc': patricks,
  'after-work-drinks-grand-central-penn-station': [g('bars-near-madison-square-garden')],
  'team-happy-hour-nyc': [['Trivia happy hours', '/blog/trivia-happy-hour-nyc'], g('birthday-bars-nyc')],
  'early-happy-hours-nyc': [['Trivia happy hours', '/blog/trivia-happy-hour-nyc']],
  'where-to-watch-football-nyc': [['Wings happy hours', '/blog/wings-happy-hour-nyc']], 'cheap-date-night-nyc': [g('birthday-bars-nyc')],
};
