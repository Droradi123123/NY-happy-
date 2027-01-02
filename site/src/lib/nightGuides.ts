/**
 * Nightlife guides computed from the live data at every build, like lib/autoGuides.ts: every number,
 * venue, night and price in them is read from the parties and bars on the site, so the text changes
 * when the calendar does and never states a fact we do not hold.
 *   - "Best clubs in NYC / Brooklyn / Manhattan": venues ranked by the nights they have on our list
 *   - "Techno / house / Latin / hip-hop clubs in NYC": the same, for one sound
 *   - "NYC nightlife guide", "How much a night out costs", "18+ clubs", "This weekend", "December"
 *   - "Best happy hours in NYC": bars scored on what their own sites publish
 * Jan 2, 2027: `updated` is the day the written part of a guide was last edited (set by hand when the prose changes,
 * never c.today: it is the article's dateModified); `listings` is the newest ticket-page read among its nights.
 * General rules that are the same everywhere (the drinking age, last call, tax, tipping) link to the
 * guides that cite their sources.
 */
import { allBars, partyData, venueOf, nightDate, cleanTitle, dealLabel, scheduleLabel, windowLabel, fmtDate, slugify, GENRE_NAME, DAYS, DAY_NAME, type Bar, type Day, type Party, type Venue } from './data';
import { trivia, venueOf as triviaVenue, DAY_PAGES, daySlugOf } from './activities';
import { headlineDrink } from './stats';
import { newestCheck } from './seo';
import type { Guide } from './guides';
import type { Cell, GuideTable } from './guideTables';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const a = (href: string, text: string) => `<a href="${href}">${esc(text)}</a>`;
const list = (xs: string[], and = 'and') => (xs.length < 3 ? xs.join(` ${and} `) : `${xs.slice(0, -1).join(', ')} ${and} ${xs[xs.length - 1]}`);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const pct = (n: number, of: number) => (of ? Math.round((100 * n) / of) : 0);
const money = (x: number) => `$${Math.round(x)}`;
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((x, y) => x - y), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** a meta description of at most 160 characters, cut at a word */
const fit = (t: string) => (t.length <= 160 ? t : `${t.slice(0, 158).replace(/[\s,;:]+\S*$/, '')}…`);
const tidy = (i: string) => i.replace(/\s*\(.*?\)\s*/g, ' ').replace(/^(for|each)\s+/i, '').replace(/^menu\s+happy\s+hour\s+/i, '').replace(/\s+/g, ' ').trim();

// ---------- dates and times in New York ----------
const nyDay = (n = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + n * 864e5));
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay(); // 0 = Sunday
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const short = (d: string) => nightDate(d, { weekday: 'short', month: 'short', day: 'numeric' });
const long = (d: string) => nightDate(d, { weekday: 'long', month: 'long', day: 'numeric' });
/** minutes after midnight, New York time; a start after midnight counts as the same night (1am = 25:00) */
function startMin(p: Party): number | null {
  const iso = p.doors_at ?? p.starts_at;
  if (!iso) return null;
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso)).split(':').map(Number);
  const t = h * 60 + m;
  return t < 6 * 60 ? t + 24 * 60 : t;
}
const clock = (t: number) => { const x = Math.round(t / 15) * 15 % (24 * 60), h = Math.floor(x / 60), mm = x % 60, h12 = h % 12 || 12; return `${h12}${mm ? `:${String(mm).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`; };
const hhMin = (t: string | null) => { const m = t?.match(/^(\d{1,2}):(\d{2})$/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

// ---------- the data, shared by every guide in this file ----------
interface Ctx { today: string; parties: Party[]; venues: Venue[]; bars: Bar[]; lists: Set<string>; dates: Set<string>; hh: Set<string> }
let _ctx: Promise<Ctx> | null = null;
function ctx(): Promise<Ctx> {
  _ctx ??= (async () => {
    const { parties, venues } = await partyData();
    const { partyLists, datePages } = await import('./partyLists');
    const { listPages } = await import('./lists');
    const today = nyDay();
    return { today, parties: parties.filter((p) => p.night_date >= today), venues, bars: await allBars(), lists: new Set((await partyLists()).map((l) => l.slug)),
      dates: new Set((await datePages()).map((d) => d.date)), hh: new Set((await listPages()).map((l) => l.slug)) };
  })();
  return _ctx;
}
/** happy-hour drink prices we quote: $2 and up (lower ones wait for a person to confirm them, as in the cheapest-happy-hours guide) */
const drinkPrice = (b: Bar) => { const d = headlineDrink(b); return !b.doubt && d !== null && d >= 2 ? d : null; };
const within = (c: Ctx, days: number) => c.parties.filter((p) => p.night_date < addDays(c.today, days));
const genreName = (g: string) => GENRE_NAME[g] ?? cap(g.replace(/-/g, ' '));
/** a link to a party list page when this build has it, else the plain words */
const listLink = (c: Ctx, slug: string, text: string) => (c.lists.has(slug) ? a(`/parties/${slug}`, text) : esc(text));
/** a date page link when the night has one (two weeks ahead), else the plain words */
const dateLink = (c: Ctx, d: string, text: string) => (c.dates.has(d) ? a(`/parties/date/${d}`, text) : esc(text));
const partyLink = (p: Party) => a(`/parties/${p.slug}`, cleanTitle(p.title));
const venueLink = (v: Venue) => a(`/parties/venue/${v.id}`, v.name);
const price = (p: Party) => (p.price_status === 'free' ? 'free' : p.price_from ? `from ${money(p.price_from)}` : 'price not listed');
const area = (v: Venue | null, p?: Party) => v?.neighborhood ?? p?.neighborhood ?? v?.borough ?? p?.borough ?? 'NYC';
const BOROUGH_SLUG: Record<string, string> = { Manhattan: 'manhattan', Brooklyn: 'brooklyn', Queens: 'queens', 'The Bronx': 'bronx', Bronx: 'bronx', 'Staten Island': 'staten-island' };

interface VStat { v: Venue; nights: Party[]; genres: [string, number][]; low: number | null; free: number; start: number | null; next: Party }
function venueStats(ps: Party[], venues: Venue[]): VStat[] {
  const by = new Map<string, Party[]>();
  for (const p of ps) by.set(p.venue_id, [...(by.get(p.venue_id) ?? []), p]);
  const out: VStat[] = [];
  for (const [id, nights] of by) {
    const v = venues.find((x) => x.id === id);
    if (!v) continue;
    const g = new Map<string, number>();
    for (const p of nights) for (const x of p.genres) g.set(x, (g.get(x) ?? 0) + 1);
    const prices = nights.map((p) => p.price_from).filter((x): x is number => !!x && x > 0);
    const starts = nights.map(startMin).filter((x): x is number => x !== null);
    out.push({ v, nights, genres: [...g].sort((x, y) => y[1] - x[1]), low: prices.length ? Math.min(...prices) : null, free: nights.filter((p) => p.price_status === 'free').length,
      start: median(starts), next: nights.find((p) => p.event_status !== 'sold_out') ?? nights[0] });
  }
  return out.sort((x, y) => y.nights.length - x.nights.length || x.v.name.localeCompare(y.v.name));
}
const sound = (s: VStat, n = 2) => (s.genres.length ? list(s.genres.slice(0, n).map(([g]) => genreName(g).toLowerCase())) : 'a mix of sounds');
const ticketsFrom = (s: VStat) => (s.low !== null ? `from ${money(s.low)}` : s.free ? 'free' : 'price not listed');
/** "tickets from $20", or the plain fact that no price is listed */
const tix = (s: VStat) => (s.low !== null ? `tickets from ${money(s.low)}` : s.free ? 'free to get in on the nights listed' : 'no ticket price listed yet');
/** party stats for a set of nights: what the answer boxes and FAQs quote */
function nightStats(ps: Party[]) {
  const prices = ps.map((p) => p.price_from).filter((x): x is number => !!x && x > 0);
  const starts = ps.map(startMin).filter((x): x is number => x !== null);
  const byDay = DAYS.map((_, i) => ps.filter((p) => weekday(p.night_date) === (i + 1) % 7).length); // mon..sun
  const boroughs = [...ps.reduce((m, p) => (p.borough ? m.set(p.borough, (m.get(p.borough) ?? 0) + 1) : m), new Map<string, number>())].sort((x, y) => y[1] - x[1]);
  const hoods = [...ps.reduce((m, p) => (p.neighborhood ? m.set(p.neighborhood, (m.get(p.neighborhood) ?? 0) + 1) : m), new Map<string, number>())].sort((x, y) => y[1] - x[1]);
  const genres = [...ps.reduce((m, p) => { for (const g of p.genres) m.set(g, (m.get(g) ?? 0) + 1); return m; }, new Map<string, number>())].sort((x, y) => y[1] - x[1]);
  return {
    n: ps.length, prices, low: prices.length ? Math.min(...prices) : null, med: median(prices), under30: prices.filter((x) => x <= 30).length,
    free: ps.filter((p) => p.price_status === 'free').length, start: median(starts), late: starts.filter((t) => t >= 22 * 60).length, starts: starts.length,
    adults: ps.filter((p) => p.age_min !== null && p.age_min >= 21).length, young: ps.filter((p) => p.age_min !== null && p.age_min < 21), aged: ps.filter((p) => p.age_min !== null).length,
    soldOut: ps.filter((p) => p.event_status === 'sold_out').length, byDay, boroughs, hoods, genres,
  };
}
const DAY_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const busiest = (byDay: number[]) => byDay.map((n, i) => [DAY_FULL[i], n] as const).sort((x, y) => y[1] - x[1]);
/** up to n nights to book: one per venue, soonest first, not sold out */
function bookable(ps: Party[], n = 6): string[] {
  const seen = new Set<string>(), out: string[] = [];
  for (const p of ps) if (p.event_status !== 'sold_out' && p.ticket_url && !seen.has(p.venue_id)) { seen.add(p.venue_id); out.push(p.slug); if (out.length >= n) break; }
  return out;
}
const TODAY_LINE = (c: Ctx) => fmtDate(c.today) ?? c.today;
const RULES = (c: Ctx) => [
  `Every night here is ${a('/blog/drinking-age-in-nyc', '21 and up')} unless the listing says otherwise, and the door checks a government photo ID; visitors from outside North America should bring a passport. Bars and clubs can serve until 4am (${a('/blog/what-time-do-bars-close-in-nyc', 'what time bars close')}), and the subway runs all night.`,
  `Ticket prices on this page are the lowest we saw on each seller's page when we last checked it (most nights sell on DICE, which shows the price with fees). Drinks inside are extra: menu prices in NYC do not include the 8.875% sales tax, and ${a('/blog/how-much-to-tip-at-a-bar-in-nyc', 'the tip')} is a dollar or more a drink.`,
];

// ---------- the tables (lib/guideTables.ts hands these ids over) ----------
export async function nightTable(id: string): Promise<GuideTable | null> {
  const c = await ctx();
  if (id.startsWith('clubs:')) {
    // clubs:<borough slug|all>:<sound|all>:<days>
    const [, b, s, d] = id.split(':');
    const ps = clubNights(c, b, s, Number(d) || 30);
    const rows = venueStats(ps, c.venues).slice(0, 30).map((x): Cell[] => [
      { text: x.v.name, href: `/parties/venue/${x.v.id}` }, { text: area(x.v) }, { text: String(x.nights.length) }, { text: x.genres.length ? x.genres.slice(0, 2).map(([g]) => genreName(g)).join(', ') : 'mixed' },
      { text: x.start !== null ? clock(x.start) : 'not listed' }, { text: ticketsFrom(x) }, { text: short(x.next.night_date), href: `/parties/${x.next.slug}` },
    ]);
    return { caption: `Venues ranked by nights on our list in the next ${Number(d) || 30} days`, head: ['Venue', 'Area', 'Nights', 'Music', 'Usual start', 'Tickets', 'Next night'], rows,
      note: `Counted on ${TODAY_LINE(c)} from the published nights on the site, refreshed every day. "Usual start" is the middle start time of the venue's nights; ticket prices are the lowest seen on the seller's page, with fees, and change.` };
  }
  if (id.startsWith('nights:')) {
    const key = id.slice(7);
    const ps = key === 'young' ? c.parties.filter((p) => p.age_min !== null && p.age_min < 21)
      : key === 'weekend' ? weekendNights(c).ps
      : key === 'december' ? c.parties.filter((p) => p.night_date.slice(5, 7) === '12' && p.night_date.slice(0, 4) === decemberYear(c))
      : key === 'january' ? c.parties.filter((p) => p.night_date.startsWith(`${januaryYear(c.today)}-01`))
      : key === 'thanksgiving' ? (() => { const d = thanksgivingNext(c.today); return c.parties.filter((p) => p.night_date >= addDays(d, -1) && p.night_date <= addDays(d, 3)); })()
      : key === 'christmas' ? (() => { const d = christmasNext(c.today); const e = addDays(d, (7 - weekday(d)) % 7 || 7); return c.parties.filter((p) => p.night_date >= addDays(d, -1) && p.night_date <= e); })()
      : key === 'mlk' ? mlkNights(c)
      : key === 'february' ? c.parties.filter((p) => p.night_date.startsWith(`${februaryYear(c.today)}-02`))
      : key === 'newyear' ? (() => { const d = newYearNext(c.today); return c.parties.filter((p) => p.night_date >= d && p.night_date <= newYearEnd(d)); })()
      : [];
    const rows = ps.slice(0, 60).map((p): Cell[] => {
      const v = venueOf(p, c.venues);
      const t = startMin(p);
      return [{ text: short(p.night_date) }, { text: cleanTitle(p.title), href: `/parties/${p.slug}` }, { text: v?.name ?? 'TBA', ...(v ? { href: `/parties/venue/${v.id}` } : {}) }, { text: area(v, p) },
        { text: t !== null ? clock(t) : '' }, { text: p.age_min ? `${p.age_min}+` : 'not stated' }, { text: p.event_status === 'sold_out' ? 'Sold out' : cap(price(p)) }];
    });
    return { caption: `${plural(ps.length, 'night')}${ps.length > 60 ? ', the first 60' : ''}`, head: ['Night', 'Party', 'Venue', 'Area', 'Starts', 'Age', 'Tickets'], rows,
      note: 'Ticket prices are the lowest listed when we last checked the ticket page, with fees; they change. Nights that are over leave this table at the next daily update.' };
  }
  if (id === 'prices:sound') {
    const ps = within(c, 60);
    const rows: Cell[][] = [];
    for (const [g, n] of nightStats(ps).genres.filter(([, n]) => n >= 5).slice(0, 14)) {
      const s = nightStats(ps.filter((p) => p.genres.includes(g)));
      if (!s.prices.length) continue;
      rows.push([{ text: genreName(g), ...(c.lists.has(g) ? { href: `/parties/${g}` } : {}) }, { text: String(n) }, { text: money(s.low!) }, { text: money(s.med!) }, { text: `${pct(s.under30, s.prices.length)}%` }]);
    }
    return { caption: 'Club ticket prices by sound, next 60 days', head: ['Sound', 'Nights', 'Cheapest', 'Typical (median)', 'Share $30 or less'], rows,
      note: `Lowest price listed per night, with fees, counted on ${TODAY_LINE(c)}. Sounds with at least five nights; a night with several genres counts under each.` };
  }
  if (id === 'nightlife-hoods') {
    const ps = within(c, 30);
    const rows: Cell[][] = [];
    for (const [h, n] of nightStats(ps).hoods.slice(0, 15)) {
      const bars = c.bars.filter((b) => slugify(b.hood) === slugify(h));
      const drinks = bars.map(drinkPrice).filter((x): x is number => x !== null);
      const vs = new Set(ps.filter((p) => p.neighborhood === h).map((p) => p.venue_id)).size;
      rows.push([{ text: h, ...(c.lists.has(slugify(h)) ? { href: `/parties/${slugify(h)}` } : {}) }, { text: String(n) }, { text: String(vs) },
        { text: bars.length ? String(bars.length) : '0', ...(bars.length && c.hh.has(bars[0].hoodSlug) ? { href: `/happy-hours/${bars[0].hoodSlug}` } : {}) }, { text: drinks.length ? money(Math.min(...drinks)) : 'none listed' }]);
    }
    return { caption: 'Neighborhoods with the most nights out, next 30 days', head: ['Neighborhood', 'Party nights', 'Venues', 'Happy hours we track', 'Cheapest happy-hour drink'], rows,
      note: `Counted on ${TODAY_LINE(c)}. Party nights are the published nights on the site; happy hours are the bars we track in the same neighborhood, with the lowest drink price their own sites list.` };
  }
  if (id.startsWith('hood:')) {
    // hood:<neighborhood slug>: the venues there, ranked by nights in the next 60 days
    const h = id.slice(5);
    const ps = hoodNights(c, h);
    const rows = venueStats(ps, c.venues).slice(0, 30).map((x): Cell[] => [
      { text: x.v.name, href: `/parties/venue/${x.v.id}` }, { text: String(x.nights.length) }, { text: x.genres.length ? x.genres.slice(0, 2).map(([g]) => genreName(g)).join(', ') : 'mixed' },
      { text: x.start !== null ? clock(x.start) : 'not listed' }, { text: ticketsFrom(x) }, { text: short(x.next.night_date), href: `/parties/${x.next.slug}` },
    ]);
    return { caption: 'Venues ranked by nights on our list in the next 60 days', head: ['Venue', 'Nights', 'Music', 'Usual start', 'Tickets', 'Next night'], rows,
      note: `Counted on ${TODAY_LINE(c)} from the published nights on the site, refreshed every day. Ticket prices are the lowest seen on the seller's page, with fees, and change.` };
  }
  if (id.startsWith('hh-day:')) {
    const d = id.slice(7) as Day;
    const rows: Cell[][] = scoredBars(c).filter(({ b }) => runsOn(b, d)).slice(0, 40).map(({ b }) => [{ text: b.name, href: `/bars/${b.slug}` }, { text: b.hood, ...(c.hh.has(b.hoodSlug) ? { href: `/happy-hours/${b.hoodSlug}` } : {}) },
      { text: dealLabel(b) ?? '' }, { text: dayHours(b, d) }, { text: fmtDate(b.checked) ?? '' }]);
    return { caption: `The top ${rows.length} happy hours on a ${DAY_NAME[d]}`, head: ['Bar', 'Neighborhood', 'Deal', `${DAY_NAME[d]} hours`, 'Checked'], rows,
      note: 'Bars whose happy hour we read on their own site in the last 30 days, scored on drink price, days a week, food and weekend or late hours. Menu prices before NYC tax (8.875%) and tip.' };
  }
  if (id === 'top-hh') {
    const rows: Cell[][] = scoredBars(c).slice(0, 40).map(({ b }) => [{ text: b.name, href: `/bars/${b.slug}` }, { text: b.hood, ...(c.hh.has(b.hoodSlug) ? { href: `/happy-hours/${b.hoodSlug}` } : {}) }, { text: dealLabel(b) ?? '' }, { text: scheduleLabel(b) }, { text: fmtDate(b.checked) ?? '' }]);
    return { caption: 'The 40 highest-scoring happy hours on our list', head: ['Bar', 'Neighborhood', 'Deal', 'When', 'Checked'], rows,
      note: 'Bars whose happy hour we read on their own site in the last 30 days, scored on drink price, days a week, food and weekend or late hours. Menu prices before NYC tax (8.875%) and tip.' };
  }
  return null;
}

// ---------- clubs ----------
const SOUNDS: Record<string, { genres: string[]; name: string }> = {
  techno: { genres: ['techno', 'trance', 'electro'], name: 'techno' },
  house: { genres: ['house', 'afro-house', 'disco', 'garage'], name: 'house music' },
  latin: { genres: ['latin', 'reggaeton'], name: 'Latin and reggaeton' },
  'hip-hop': { genres: ['hip-hop', 'r-and-b'], name: 'hip-hop and R&B' },
  afro: { genres: ['afrobeats', 'amapiano', 'afro-house', 'dancehall'], name: 'Afrobeats, amapiano and dancehall' },
  reggaeton: { genres: ['reggaeton'], name: 'reggaeton' },
  edm: { genres: ['edm', 'trance', 'dubstep'], name: 'EDM and trance' },
};
function clubNights(c: Ctx, b: string, s: string, days: number) {
  return within(c, days).filter((p) => (b === 'all' || BOROUGH_SLUG[p.borough ?? ''] === b) && (s === 'all' || p.genres.some((g) => SOUNDS[s].genres.includes(g))));
}

interface ClubSpec { slug: string; lead: string; keyword: string; title: string; h1: string; short: string; borough: string; sound: string; days: number; place: string; related: [string, string][] }
const CLUBS: ClubSpec[] = [
  { slug: 'best-clubs-in-nyc', lead: 'The best clubs in NYC', keyword: 'best clubs in nyc', title: 'Best Clubs in NYC: Ranked by Nights on the Calendar', h1: 'The best clubs in NYC right now, ranked by nights on the calendar', short: 'Best clubs in NYC', borough: 'all', sound: 'all', days: 30, place: 'NYC',
    related: [['Parties tonight', '/parties/tonight'], ['Parties this weekend', '/parties/this-weekend'], ['Best clubs in Brooklyn', '/blog/best-clubs-in-brooklyn'], ['Best clubs in Manhattan', '/blog/best-clubs-in-manhattan'], ['NYC nightlife guide', '/blog/nyc-nightlife-guide'], ['All party genres', '/parties/genres']] },
  { slug: 'best-clubs-in-brooklyn', lead: 'The best clubs in Brooklyn', keyword: 'best clubs in brooklyn', title: 'Best Clubs in Brooklyn: Where the Nights Are', h1: 'The best clubs in Brooklyn, ranked by nights on the calendar', short: 'Best clubs in Brooklyn', borough: 'brooklyn', sound: 'all', days: 30, place: 'Brooklyn',
    related: [['Parties in Brooklyn', '/parties/brooklyn'], ['Parties tonight in Brooklyn', '/parties/brooklyn/tonight'], ['Bushwick bar crawl', '/blog/bushwick-bar-crawl'], ['Williamsburg bar crawl', '/blog/williamsburg-bar-crawl'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc']] },
  { slug: 'best-clubs-in-manhattan', lead: 'The best clubs in Manhattan', keyword: 'best clubs in manhattan', title: 'Best Clubs in Manhattan: Ranked by Nights Listed', h1: 'The best clubs in Manhattan, ranked by nights on the calendar', short: 'Best clubs in Manhattan', borough: 'manhattan', sound: 'all', days: 30, place: 'Manhattan',
    related: [['Parties in Manhattan', '/parties/manhattan'], ['Parties tonight in Manhattan', '/parties/manhattan/tonight'], ['Lower East Side bar crawl', '/blog/lower-east-side-bar-crawl'], ['Chelsea bar crawl', '/blog/chelsea-bar-crawl'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc']] },
  { slug: 'techno-clubs-nyc', lead: 'Techno clubs in NYC', keyword: 'techno clubs nyc', title: 'Techno Clubs NYC: Where the Techno Nights Are', h1: 'Techno clubs in NYC: the venues with the most techno nights', short: 'Techno clubs', borough: 'all', sound: 'techno', days: 60, place: 'NYC',
    related: [['Techno parties', '/parties/techno'], ['Raves and warehouse parties', '/parties/warehouse-raves'], ['After hours', '/parties/after-hours'], ['House music clubs', '/blog/house-music-clubs-nyc'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc']] },
  { slug: 'house-music-clubs-nyc', lead: 'House music clubs in NYC', keyword: 'house music clubs nyc', title: 'House Music Clubs NYC: Venues With the Most Nights', h1: 'House music clubs in NYC: where house, disco and afro house play', short: 'House music clubs', borough: 'all', sound: 'house', days: 60, place: 'NYC',
    related: [['House parties', '/parties/house'], ['Disco parties', '/parties/disco'], ['Afro house parties', '/parties/afro-house'], ['Techno clubs', '/blog/techno-clubs-nyc'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc']] },
  { slug: 'latin-clubs-nyc', lead: 'Latin clubs in NYC', keyword: 'latin clubs nyc', title: 'Latin Clubs NYC: Reggaeton and Latin Nights', h1: 'Latin clubs in NYC: where the reggaeton and Latin nights are', short: 'Latin clubs', borough: 'all', sound: 'latin', days: 60, place: 'NYC',
    related: [['Latin parties', '/parties/latin'], ['Reggaeton parties', '/parties/reggaeton'], ['Hip-hop clubs', '/blog/hip-hop-clubs-nyc'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc']] },
  { slug: 'hip-hop-clubs-nyc', lead: 'Hip hop clubs in NYC', keyword: 'hip hop clubs nyc', title: 'Hip Hop Clubs NYC: Hip-Hop and R&B Nights', h1: 'Hip hop clubs in NYC: where the hip-hop and R&B nights are', short: 'Hip-hop clubs', borough: 'all', sound: 'hip-hop', days: 60, place: 'NYC',
    related: [['Hip-hop parties', '/parties/hip-hop'], ['R&B parties', '/parties/r-and-b'], ['Latin clubs', '/blog/latin-clubs-nyc'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc']] },
  { slug: 'afrobeats-clubs-nyc', lead: 'Afrobeats clubs in NYC', keyword: 'afrobeats clubs nyc', title: 'Afrobeats Clubs NYC: Amapiano, Afro House, Dancehall', h1: 'Afrobeats clubs in NYC: where the afrobeats, amapiano and dancehall nights are', short: 'Afrobeats clubs', borough: 'all', sound: 'afro', days: 60, place: 'NYC',
    related: [['Afrobeats parties', '/parties/afrobeats'], ['Amapiano parties', '/parties/amapiano'], ['Afro house parties', '/parties/afro-house'], ['Dancehall parties', '/parties/dancehall'], ['Hip-hop clubs', '/blog/hip-hop-clubs-nyc'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc']] },
  { slug: 'reggaeton-clubs-nyc', lead: 'Reggaeton clubs in NYC', keyword: 'reggaeton clubs nyc', title: 'Reggaeton Clubs NYC: Where the Perreo Nights Are', h1: 'Reggaeton clubs in NYC: the venues with the most reggaeton nights', short: 'Reggaeton clubs', borough: 'all', sound: 'reggaeton', days: 60, place: 'NYC',
    related: [['Reggaeton parties', '/parties/reggaeton'], ['Latin parties', '/parties/latin'], ['Latin clubs', '/blog/latin-clubs-nyc'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc']] },
  { slug: 'edm-clubs-nyc', lead: 'EDM clubs in NYC', keyword: 'edm clubs nyc', title: 'EDM Clubs NYC: EDM and Trance Nights, Ranked', h1: 'EDM clubs in NYC: where the EDM and trance headliners play', short: 'EDM clubs', borough: 'all', sound: 'edm', days: 60, place: 'NYC',
    related: [['EDM parties', '/parties/edm'], ['Trance parties', '/parties/trance'], ['Techno clubs', '/blog/techno-clubs-nyc'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc']] },
];

function clubGuide(c: Ctx, s: ClubSpec): Guide | null {
  const ps = clubNights(c, s.borough, s.sound, s.days);
  const vs = venueStats(ps, c.venues);
  if (vs.length < (s.sound === 'all' ? 1 : 3)) return null; // a one-sound ranking needs at least three venues
  const st = nightStats(ps);
  const top = vs.slice(0, 10);
  const what = s.sound === 'all' ? 'nights' : `${SOUNDS[s.sound].name} nights`;
  const span = s.days === 30 ? 'the next 30 days' : `the next ${s.days} days`;
  const days = busiest(st.byDay);
  const t3 = top.slice(0, 3).map((x) => `${x.v.name} (${plural(x.nights.length, 'night')})`);
  const lead = s.sound === 'all'
    ? `Ranking clubs by taste starts arguments; ranking them by what is on the calendar does not. We count the published nights at every venue on our list for ${span}, from the ticket pages we read, and rank the venues by that count.`
    : `A club's sound is whatever it books. We count the ${SOUNDS[s.sound].name} nights on our list for ${span} (a night counts when its seller tags it ${list(SOUNDS[s.sound].genres.map((g) => genreName(g).toLowerCase()), 'or')}) and rank the venues by how many they host.`;
  const boroughLine = s.borough === 'all' && st.boroughs.length > 1
    ? `${cap(list(st.boroughs.map(([b, n]) => `${b} has ${n} (${pct(n, st.n)}%)`)))}.`
    : s.borough !== 'all' ? `${cap(list(st.hoods.slice(0, 4).map(([h, n]) => `${h} has ${n}`)))}${st.hoods.length > 4 ? `, and ${plural(st.hoods.length - 4, 'more neighborhood')} share the rest` : ''}.` : '';
  const sections: Guide['sections'] = [
    { h2: `The top ${top.length}, one by one`, paras: top.map((x, i) => `<strong>${i + 1}. ${venueLink(x.v)}</strong>, ${esc(area(x.v))}: ${plural(x.nights.length, s.sound === 'all' ? 'night' : `${SOUNDS[s.sound].name} night`)} in ${span}, ${!x.genres.length ? 'with no genre tagged by the seller' : s.sound === 'all' ? `mostly ${esc(sound(x))}` : `with ${esc(sound(x))} on the bills`}. ${x.start !== null ? `Nights usually start around ${clock(x.start)}; ` : ''}${tix(x)}. Next up: ${partyLink(x.next)} on ${short(x.next.night_date)}${x.next.event_status === 'sold_out' ? ' (sold out)' : `, ${price(x.next)}`}.`) },
    { h2: s.borough === 'all' ? 'Where the nights are' : `Where in ${s.place}`, paras: [
      `We list ${plural(st.n, what.replace(/s$/, ''), what)} at ${plural(vs.length, 'venue')} for ${span}. ${boroughLine}`,
      s.borough === 'all'
        ? `By neighborhood, ${list(st.hoods.slice(0, 5).map(([h, n]) => `${esc(h)} (${n})`))} lead. ${listLink(c, 'brooklyn', 'Brooklyn')}, ${listLink(c, 'manhattan', 'Manhattan')} and ${listLink(c, 'queens', 'Queens')} each have their own party list, night by night.`
        : `Every ${s.place} night is on the ${listLink(c, s.borough, `parties in ${s.place}`)} page, and tonight's are on ${listLink(c, `${s.borough}/tonight`, `parties tonight in ${s.place}`)}.`,
    ] },
    { h2: 'When to go and what it costs', paras: [
      `${days[0][0]} is the busiest night with ${plural(days[0][1], 'night')}, then ${days[1][0]} (${days[1][1]}) and ${days[2][0]} (${days[2][1]}).${days[0][1] + days[1][1] > st.n * 0.6 ? ' Most of the calendar is Friday and Saturday; midweek nights are fewer, cheaper and easier to get into.' : ''}${st.start !== null ? ` The typical night starts around ${clock(st.start)}, and ${pct(st.late, st.starts)}% start at 10pm or later.` : ''}`,
      st.prices.length ? `Tickets start at ${money(st.low!)} and the typical lowest price is ${money(st.med!)}; ${pct(st.under30, st.prices.length)}% of the priced nights cost $30 or less${st.free ? `, and ${plural(st.free, 'night is', 'nights are')} free` : ''}. ${st.soldOut ? `${plural(st.soldOut, 'night was', 'nights were')} already sold out when we last checked, so buy early for the big names.` : ''}` : 'The sellers have not published prices for these nights yet.',
    ] },
    { h2: 'Before you go', paras: RULES(c) },
  ];
  if (s.sound === 'all') sections.splice(2, 0, { h2: 'By sound', paras: [
    `The most booked sounds are ${list(st.genres.slice(0, 6).map(([g, n]) => `${listLink(c, g, genreName(g).toLowerCase())} (${n})`))}. For one sound, see ${a('/blog/techno-clubs-nyc', 'techno clubs')}, ${a('/blog/house-music-clubs-nyc', 'house music clubs')}, ${a('/blog/latin-clubs-nyc', 'Latin clubs')}, ${a('/blog/reggaeton-clubs-nyc', 'reggaeton clubs')}, ${a('/blog/hip-hop-clubs-nyc', 'hip hop clubs')}, ${a('/blog/afrobeats-clubs-nyc', 'afrobeats clubs')} and ${a('/blog/edm-clubs-nyc', 'EDM clubs')}.`,
  ] });
  else {
    const pages = SOUNDS[s.sound].genres.filter((g) => c.lists.has(g));
    sections.splice(2, 0, { h2: 'Who else plays it', paras: [
      `Beyond the top ${top.length}, ${vs.length > top.length ? `${plural(vs.length - top.length, 'more venue')} host at least one ${SOUNDS[s.sound].name} night in ${span}; they are in the table below.` : 'no other venue on our list has one in that time.'}${pages.length ? ` Every night is on the ${list(pages.map((g) => listLink(c, g, `${genreName(g).toLowerCase()} parties`)))} ${pages.length > 1 ? 'pages' : 'page'}.` : ''}`,
    ] });
  }
  const faq = [
    { q: s.sound === 'all' ? `What is the best club in ${s.place}?` : `What is the best ${SOUNDS[s.sound].name} club in NYC?`, a: `There is no single answer, but by nights on the calendar ${vs[0].v.name} leads with ${plural(vs[0].nights.length, 'night')} in ${span}${vs[1] ? `, ahead of ${vs[1].v.name} (${vs[1].nights.length})` : ''}${vs[2] ? ` and ${vs[2].v.name} (${vs[2].nights.length})` : ''}.` },
    ...(st.start !== null ? [{ q: `What time do ${s.sound === 'all' ? `clubs in ${s.place}` : `${SOUNDS[s.sound].name} nights`} start?`, a: `The typical night on our list starts around ${clock(st.start)}; ${pct(st.late, st.starts)}% start at 10pm or later. Clubs can serve until 4am.` }] : []),
    ...(st.prices.length ? [{ q: `How much does it cost to get in?`, a: `Tickets on our list start at ${money(st.low!)}; the typical lowest price is ${money(st.med!)}, with fees. ${pct(st.under30, st.prices.length)}% of the priced nights cost $30 or less.` }] : []),
    { q: 'Do I need to be 21?', a: st.young.length ? `Almost always: ${st.aged ? `${pct(st.adults, st.aged)}%` : 'most'} of these nights are 21+, and ${plural(st.young.length, 'night is', 'nights are')} open to 18+. Bring a government photo ID.` : `Yes: every night here with an age limit is 21+. Bring a government photo ID.` },
    { q: `Which night is busiest?`, a: `${days[0][0]}, with ${days[0][1]} of the ${st.n} nights, then ${days[1][0]}.` },
  ];
  return {
    slug: s.slug, status: 'published', published: '2026-10-30', updated: '2026-11-04',
    title: s.title, h1: s.h1, short: s.short, keyword: s.keyword,
    description: fit(`${s.lead}, ranked by the nights each has on the calendar: music, start times, ticket prices and the next night, updated daily.`),
    answer: `The ${s.sound === 'all' ? `${s.place} clubs` : `${SOUNDS[s.sound].name} venues`} with the most nights on our list for ${span} are ${list(t3)}. We count ${plural(st.n, what.replace(/s$/, ''), what)} at ${plural(vs.length, 'venue')}${st.prices.length ? `. Tickets start at ${money(st.low!)} (typically ${money(st.med!)})` : ''}${st.start !== null ? ` and the typical night starts around ${clock(st.start)}` : ''}.`,
    intro: [lead, `Below: the top ${top.length} with what they play and their next night, where the nights are, when to go and what it costs, and a table of every venue with the date of its next night. Ticket buttons go straight to the seller.`].join('\n\n'),
    nights: bookable(top.map((x) => x.next).concat(ps)), nightsTitle: 'Next nights at these clubs', venues: top.map((x) => x.v.id),
    sections, faq,
    table: `clubs:${s.borough}:${s.sound}:${s.days}`, tableTitle: s.borough === 'all' && s.sound === 'all' ? 'Every venue, ranked' : `Every ${s.sound === 'all' ? s.place : SOUNDS[s.sound].name} venue, ranked`,
    method: `Counted on ${TODAY_LINE(c)} from the published nights on the site (most read from DICE, the rest from the sellers' own pages), and recomputed every day. A venue's rank is its number of ${what} in ${span}; music is the genres the sellers tag; prices are the lowest listed, with fees. We do not take payment for placement.`,
    related: s.related,
  };
}

// ---------- NYC nightlife guide ----------
function nightlifeGuide(c: Ctx): Guide | null {
  const ps = within(c, 30);
  if (ps.length < 10) return null;
  const st = nightStats(ps);
  const vs = venueStats(ps, c.venues);
  const hh = c.bars.filter((b) => b.windows.length && !b.doubt);
  const priced = hh.map(drinkPrice).filter((x): x is number => x !== null);
  const startCount = new Map<number, number>();
  for (const b of hh) for (const w of b.windows) { const m = hhMin(w.start); if (m !== null && m >= 12 * 60 && m <= 19 * 60) startCount.set(m, (startCount.get(m) ?? 0) + 1); }
  const hhStart = [...startCount].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null;
  const wkend = hh.filter((b) => b.weekend).length, late = hh.filter((b) => b.late).length;
  const days = busiest(st.byDay);
  return {
    slug: 'nyc-nightlife-guide', status: 'published', published: '2026-10-30', updated: '2026-11-02',
    title: 'NYC Nightlife Guide: Happy Hour, Clubs and Costs', h1: 'The NYC nightlife guide: from happy hour to last call, by the numbers', short: 'NYC nightlife guide', keyword: 'nyc nightlife guide',
    description: fit(`Our NYC nightlife guide, built on data: ${st.n} party nights in the next 30 days, ${hh.length} happy hours, what a night costs and the rules to know.`),
    answer: `A night out in NYC runs on two clocks: happy hour, most often from ${hhStart !== null ? clock(hhStart) : 'the late afternoon'}, and club nights that typically start around ${st.start !== null ? clock(st.start) : 'late evening'}. In the next 30 days we list ${st.n} party nights at ${vs.length} venues, ${list(st.boroughs.slice(0, 3).map(([b, n]) => `${pct(n, st.n)}% in ${b}`))}, with tickets from ${st.low !== null ? money(st.low) : 'free'} (typically ${st.med !== null ? money(st.med) : 'not listed'}), and ${hh.length} happy hours${priced.length ? ` with drinks from ${money(Math.min(...priced))}` : ''}.`,
    intro: [
      'Most nightlife guides are a list of places someone likes. This one is built from what we track: the happy hours bars publish on their own sites and the club nights sold on the ticket pages. Every number below is computed from that data and updates daily.',
      `Read it in order: how the night runs, where to go, what it costs, and the rules that catch visitors out.`,
    ].join('\n\n'),
    nights: bookable(ps), nightsTitle: 'Coming up this week', venues: vs.slice(0, 6).map((x) => x.v.id),
    sections: [
      { h2: 'How a night out runs', paras: [
        `Start early. ${hhStart !== null ? `The most common happy-hour start on our list is ${clock(hhStart)}` : 'Happy hours start in the afternoon'}, and ${pct(hh.filter((b) => b.windows.some((w) => (hhMin(w.end) ?? 0) >= 19 * 60)).length, hh.length)}% of the bars run it until 7pm or later. ${a('/happy-hours/now', 'Happy hours on right now')} shows the ones running as you read this.`,
        `Then the party. ${st.start !== null ? `The typical club night starts around ${clock(st.start)} and ${pct(st.late, st.starts)}% start at 10pm or later` : 'Club nights start late'}; bars and clubs can serve until 4am. ${late ? `${plural(late, 'bar')} on our list run a second, late-night happy hour (${a('/blog/reverse-happy-hour-nyc', 'reverse happy hour')}).` : ''}`,
        `${days[0][0]} is the biggest night with ${days[0][1]} parties in the next 30 days, then ${days[1][0]} (${days[1][1]}); ${days[days.length - 1][0]} is the quietest (${days[days.length - 1][1]}). Every night has its own page: ${listLink(c, 'tonight', 'parties tonight')}, ${listLink(c, 'this-weekend', 'this weekend')} and ${a('/parties', 'every party')}.`,
      ] },
      { h2: 'Where to go', paras: [
        `${st.boroughs.map(([b, n], i) => (i ? `${b} ${n}` : `${b} has ${n} of the nights`)).join(', ').replace(/, ([^,]+)$/, ' and $1')}. The neighborhoods with the most are ${list(st.hoods.slice(0, 6).map(([h, n]) => `${esc(h)} (${n})`))}; the table below adds the happy hours in each.`,
        `The venues with the most nights are ${list(vs.slice(0, 5).map((x) => `${venueLink(x.v)} (${x.nights.length})`))}. The full ranking is in ${a('/blog/best-clubs-in-nyc', 'the best clubs in NYC')}, with ${a('/blog/best-clubs-in-brooklyn', 'Brooklyn')} and ${a('/blog/best-clubs-in-manhattan', 'Manhattan')} on their own. For a neighborhood, see ${a('/blog/best-neighborhoods-for-nightlife-nyc', 'the best neighborhoods for nightlife')}${nightlifeHoods(c).length ? `, or the guides to ${list(nightlifeHoods(c).map(([s, n]) => a(`/blog/${s}-nightlife`, `${n} nightlife`)))}` : ''}.`,
        `By sound: ${list(st.genres.slice(0, 6).map(([g, n]) => `${listLink(c, g, genreName(g).toLowerCase())} (${n})`))}. ${a('/parties/genres', 'Every genre')} has a page.`,
      ] },
      { h2: 'What it costs', paras: [
        `${priced.length ? `The typical cheapest happy-hour drink on our list is ${money(median(priced)!)} and the cheapest is ${money(Math.min(...priced))} (${a('/blog/cheapest-happy-hours-nyc', 'the cheapest happy hours')}).` : ''} ${st.prices.length ? `Club tickets start at ${money(st.low!)}; the typical lowest price is ${money(st.med!)}, and ${pct(st.under30, st.prices.length)}% of priced nights cost $30 or less.` : ''} ${st.free ? `${plural(st.free, 'night is', 'nights are')} free (${listLink(c, 'free', 'free parties')}).` : ''}`,
        `The full budget, with tax and tip, is in ${a('/blog/how-much-does-a-night-out-cost-in-nyc', 'how much a night out costs in NYC')}.`,
      ] },
      { h2: 'Weekends, late nights and the week', paras: [
        `${plural(wkend, 'bar')} on our list run a happy hour on Saturday or Sunday (${a('/blog/best-weekend-happy-hours-nyc', 'weekend happy hours')}). Midweek is cheaper and easier: ${a('/trivia', 'trivia nights')} fill Monday to Thursday, and ${listLink(c, 'thursday', 'Thursday night parties')} are where the week starts for many. Night by night: ${list(WEEKNIGHTS.map((d) => a(`/blog/things-to-do-in-nyc-on-a-${DAY_NAME[d].toLowerCase()}-night`, DAY_NAME[d])))}.`,
        `What is coming up this weekend is in ${a('/blog/things-to-do-in-nyc-this-weekend', 'things to do in NYC this weekend')}; for the holidays, ${a('/blog/things-to-do-in-nyc-in-december', 'December in NYC')}.`,
      ] },
      { h2: 'Rules to know', paras: [
        ...RULES(c),
        `Drinking on the street is not allowed (${a('/blog/can-you-drink-in-public-in-nyc', 'can you drink in public in NYC')}), and happy hour itself has its own rules in New York (${a('/blog/is-happy-hour-legal-in-new-york', 'is happy hour legal')}).`,
      ] },
    ],
    faq: [
      { q: 'Where is the best nightlife in NYC?', a: `By nights on the calendar, ${st.boroughs[0][0]}: it has ${pct(st.boroughs[0][1], st.n)}% of the party nights we list for the next 30 days, led by ${list(nightStats(ps.filter((p) => p.borough === st.boroughs[0][0])).hoods.slice(0, 3).map(([h]) => h))}.` },
      ...(st.start !== null ? [{ q: 'What time does nightlife start in NYC?', a: `Happy hour ${hhStart !== null ? `most often starts at ${clock(hhStart)}` : 'starts in the afternoon'}; club nights typically start around ${clock(st.start)}. Bars and clubs can serve until 4am.` }] : []),
      { q: 'What is the best night to go out in NYC?', a: `${days[0][0]} has the most parties on our list (${days[0][1]} in the next 30 days), then ${days[1][0]} (${days[1][1]}).` },
      ...(st.prices.length && priced.length ? [{ q: 'How expensive is NYC nightlife?', a: `Happy-hour drinks on our list typically start at ${money(median(priced)!)}; club tickets typically start at ${money(st.med!)} with fees. Add 8.875% tax and the tip on drinks.` }] : []),
      { q: 'Is NYC nightlife 21+?', a: `Almost all of it: ${st.aged ? pct(st.adults, st.aged) : 100}% of the nights we list with an age limit are 21+; our 18+ clubs guide lists the exceptions.` },
    ],
    table: 'nightlife-hoods', tableTitle: 'Neighborhoods ranked by nights out',
    method: `Computed on ${TODAY_LINE(c)} from the ${st.n} published party nights on the site for the next 30 days and the ${hh.length} happy hours we track (each read from the bar's own site), and recomputed every day.`,
    related: [['Happy hours right now', '/happy-hours/now'], ['Parties tonight', '/parties/tonight'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc'], ['Things to do in NYC at night', '/blog/things-to-do-in-nyc-at-night'], ['The happy hour map', '/map/happy-hours']],
  };
}

// ---------- what a night out costs ----------
function costGuide(c: Ctx): Guide | null {
  const ps = within(c, 60);
  const st = nightStats(ps);
  const priced = c.bars.map(drinkPrice).filter((x): x is number => x !== null);
  if (st.prices.length < 10 || priced.length < 10) return null;
  const drink = median(priced)!, ticket = st.med!;
  const TAX = 0.08875;
  // two happy-hour drinks and two at the club's bar are not ours to price; the budget counts what we hold
  const hhTotal = 2 * drink * (1 + TAX) + 2; // two drinks, tax, a dollar tip each
  const total = hhTotal + ticket;
  const wk = ps.filter((p) => [5, 6].includes(weekday(p.night_date)));
  const mid = ps.filter((p) => [1, 2, 3, 4].includes(weekday(p.night_date)));
  const sw = nightStats(wk), sm = nightStats(mid);
  const bo = st.boroughs.map(([b]) => [b, nightStats(ps.filter((p) => p.borough === b))] as const).filter(([, s]) => s.prices.length >= 5);
  return {
    slug: 'how-much-does-a-night-out-cost-in-nyc', status: 'published', published: '2026-10-30', updated: '2026-10-30',
    title: 'How Much Does a Night Out Cost in NYC? Real Prices', h1: 'How much does a night out cost in NYC? Drinks, tickets, tax and tip', short: 'Cost of a night out', keyword: 'how much does a night out cost in nyc',
    description: fit(`How much does a night out cost in NYC? Typical happy-hour drink ${money(drink)}, club ticket ${money(ticket)}, plus tax and tip, by sound, night and borough.`),
    answer: `About ${money(total)} per person for two happy-hour drinks and a club ticket, using the typical prices on our list: the typical cheapest happy-hour drink is ${money(drink)} (${money(drink * (1 + TAX))} with 8.875% tax, plus a dollar or more tip) and the typical lowest club ticket is ${money(ticket)} with fees. Drinks inside the club are extra, and ${pct(st.under30, st.prices.length)}% of club nights cost $30 or less to get in.`,
    intro: [
      'What a night out in New York costs depends on three numbers: what you drink before, what you pay at the door, and what you drink inside. We track the first two, from the happy hours bars publish on their own sites and the ticket prices on the sellers\' pages. The third we do not hold, so we do not guess it.',
      `All prices below are computed from our data on ${TODAY_LINE(c)} and change daily.`,
    ].join('\n\n'),
    nights: bookable(ps.filter((p) => (p.price_from !== null && p.price_from <= 30) || p.price_status === 'free')), nightsTitle: 'Nights for $30 or less',
    sections: [
      { h2: 'Before the party: happy hour', paras: [
        `Across the ${priced.length} happy hours with a drink price on our list, the typical cheapest drink is ${money(drink)} and the cheapest is ${money(Math.min(...priced))}; ${pct(priced.filter((x) => x <= 6).length, priced.length)}% have a drink at $6 or less (${a('/happy-hours/cheap-drinks', 'drinks $6 and under')}).`,
        `Menu prices do not include the 8.875% sales tax, and the custom is to tip a dollar or more a drink (${a('/blog/how-much-to-tip-at-a-bar-in-nyc', 'how much to tip')}). Two drinks at ${money(drink)} come to about ${money(hhTotal)} with tax and tip.`,
      ] },
      { h2: 'At the door: club tickets', paras: [
        `For the ${plural(st.n, 'night')} on our list in the next 60 days, the cheapest ticket is ${money(st.low!)} and the typical lowest price is ${money(ticket)}, with fees; ${pct(st.under30, st.prices.length)}% cost $30 or less${st.free ? ` and ${plural(st.free, 'night is', 'nights are')} free` : ''}. The price on the seller's page usually rises as tiers sell out, so the earlier you buy, the closer you pay to the lowest price.`,
        sw.med !== null && sm.med !== null ? `Fridays and Saturdays typically start at ${money(sw.med)}; Monday to Thursday at ${money(sm.med)}.${sm.med < sw.med ? ' Midweek is the cheaper night out.' : ''}` : '',
        bo.length > 1 ? `By borough: ${list(bo.map(([b, s]) => `${b} typically ${money(s.med!)}`))}.` : '',
      ].filter(Boolean) },
      { h2: 'By sound', paras: [
        'Some sounds cost more than others to see: a touring headliner sells at a higher price than a local residency. The table below has the cheapest and typical ticket for every sound with at least five nights.',
      ] },
      { h2: 'Ways to spend less', paras: [
        `Go midweek, buy early, and drink at happy hour near the venue: every party page lists the closest happy hours, and ${a('/blog/cheapest-happy-hours-nyc', 'the cheapest happy hours')} are by neighborhood. ${listLink(c, 'free', 'Free parties')} and ${a('/blog/free-things-to-do-in-nyc-at-night', 'free things to do at night')} cost nothing at the door.`,
        'The subway is the cheapest way home and runs all night.',
      ] },
    ],
    faq: [
      { q: 'How much is a drink at a bar in NYC?', a: `At happy hour, the typical cheapest drink on our list is ${money(drink)} before 8.875% tax and tip; the cheapest is ${money(Math.min(...priced))}. Regular menu prices are higher and not something we track.` },
      { q: 'How much are club tickets in NYC?', a: `The typical lowest price is ${money(ticket)} with fees; the cheapest night on our list is ${money(st.low!)}, and ${pct(st.under30, st.prices.length)}% cost $30 or less.` },
      { q: 'Is it cheaper to go out midweek?', a: sw.med !== null && sm.med !== null ? `On our list, Friday and Saturday tickets typically start at ${money(sw.med)} and Monday to Thursday at ${money(sm.med)}.` : 'Midweek nights are often cheaper; check the price on each party page.' },
      { q: 'Do NYC prices include tax?', a: 'No. Menu prices in New York City do not include the 8.875% sales tax. Ticket prices on DICE are shown with fees.' },
      { q: 'How much should I tip?', a: 'A dollar or more per drink, or 18 to 20 percent on a tab. Tip on the regular price, not the happy-hour price.' },
    ],
    table: 'prices:sound', tableTitle: 'Club ticket prices by sound',
    method: `Computed on ${TODAY_LINE(c)} from the cheapest drink each bar's own site lists at happy hour (${priced.length} bars) and the lowest ticket price on the seller's page for each of the ${st.n} nights in the next 60 days, recomputed daily. The budget counts two happy-hour drinks at the typical price, 8.875% tax, a dollar tip per drink and the typical ticket; it leaves out drinks inside the venue and the ride home.`,
    related: [['Drinks $6 and under', '/happy-hours/cheap-drinks'], ['Cheapest happy hours', '/blog/cheapest-happy-hours-nyc'], ['Free parties', '/parties/free'], ['Cheap date night', '/blog/cheap-date-night-nyc'], ['NYC nightlife guide', '/blog/nyc-nightlife-guide']],
  };
}

// ---------- 18+ ----------
function youngGuide(c: Ctx): Guide | null {
  const ys = c.parties.filter((p) => p.age_min !== null && p.age_min < 21);
  const st = nightStats(c.parties);
  if (!c.parties.length) return null;
  const vs = venueStats(ys, c.venues);
  return {
    slug: '18-plus-clubs-nyc', status: 'published', published: '2026-10-30', updated: '2026-10-30',
    title: '18+ Clubs in NYC: Every 18 and Over Night We List', h1: '18+ clubs in NYC: the nights you can get into under 21', short: '18+ clubs', keyword: '18+ clubs in nyc',
    description: fit(`18+ clubs in NYC: of ${st.n} upcoming nights on our list, ${ys.length} let in 18 to 20 year olds. Every one, with the venue, date and price, updated daily.`),
    answer: ys.length
      ? `Most NYC clubs are 21+: of the ${st.n} upcoming nights we list, ${ys.length} ${ys.length === 1 ? 'is' : 'are'} open to under-21s, at ${list(vs.map((x) => `${x.v.name} in ${area(x.v)}`))}. The first is ${cleanTitle(ys[0].title)} on ${long(ys[0].night_date)}. New York's drinking age is 21, so an 18+ night means you can dance but not drink.`
      : `Right now none of the ${st.n} upcoming nights on our list is open to under-21s: every NYC club night we track is 21+. This page updates daily, so check back; the drinking age in New York is 21.`,
    intro: [
      `The age limit is set by each party, not by the club, and it is printed on the ticket page. We read it from there for every night we list: ${st.aged ? `${pct(st.adults, st.aged)}%` : 'nearly all'} of the nights with a stated limit are 21+, so 18+ nights are rare and worth booking early.`,
      'An 18+ night lets you in, not to the bar: New York\'s drinking age is 21, the door checks ID, and venues often mark under-21s with a wristband or stamp so the bar can tell. Bring a government photo ID; the accepted ones are in <a href="/blog/drinking-age-in-nyc">our guide to the drinking age</a>.',
    ].join('\n\n'),
    nights: bookable(ys), nightsTitle: '18+ nights to book', venues: vs.map((x) => x.v.id),
    sections: [
      { h2: 'Where the 18+ nights are', paras: ys.length ? vs.map((x) => `${venueLink(x.v)} in ${esc(area(x.v))}: ${list(x.nights.map((p) => `${partyLink(p)} on ${short(p.night_date)} (${p.age_min}+, ${p.event_status === 'sold_out' ? 'sold out' : price(p)})`))}.`) : ['No 18+ nights are listed right now. The 21+ list is on the parties page.'] },
      { h2: 'How 18+ nights work', paras: [
        `The limit is per night: a venue that hosts an 18+ party one night can be 21+ the next, so check the age on each party page (it is on every card on this site). ${a('/blog/drinking-age-in-nyc', 'The drinking age in NYC')} explains which IDs bars accept.`,
        'Under-21s cannot buy or be served alcohol anywhere in New York, and a fake ID is a crime. Expect an ID check at the door and the same security as any club night.',
      ] },
      { h2: 'If you are 21 or over', paras: [
        `Everything else is open to you: ${listLink(c, 'tonight', 'parties tonight')}, ${a('/blog/best-clubs-in-nyc', 'the best clubs in NYC')} and ${listLink(c, '21-plus', '21+ parties')}.`,
      ] },
    ],
    faq: [
      { q: 'Are there 18+ clubs in NYC?', a: ys.length ? `Yes, a few nights: ${ys.length} of the ${st.n} upcoming nights on our list are open to under-21s.` : `Not right now on our list: every upcoming night we track is 21+.` },
      { q: 'Can you drink at an 18+ club?', a: 'Only if you are 21 or over. The drinking age in New York is 21; under-21s are often marked with a wristband or stamp at the door.' },
      { q: 'What ID do I need?', a: 'A valid government photo ID: a U.S. or Canadian driver\'s license or ID card, a passport from any country, or a U.S. military ID.' },
      { q: 'Who sets the age limit?', a: 'The party does, night by night, and it is printed on the ticket page. The same venue can be 18+ one night and 21+ the next.' },
    ],
    table: 'nights:young', tableTitle: 'Every 18+ night we list', minRows: 1,
    method: `Counted on ${TODAY_LINE(c)} from the age limit on each party's ticket page, for every upcoming night on the site, and recomputed daily.`,
    related: [['Drinking age in NYC', '/blog/drinking-age-in-nyc'], ['18+ parties', '/parties/18-plus'], ['Parties tonight', '/parties/tonight'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc']],
  };
}

// ---------- this weekend ----------
function weekendNights(c: Ctx) {
  const dw = weekday(c.today);
  // Friday to Sunday: this one while it lasts (from Friday to Sunday), else the next
  const fri = dw === 5 ? c.today : dw === 6 ? addDays(c.today, -1) : dw === 0 ? addDays(c.today, -2) : addDays(c.today, 5 - dw);
  const sun = addDays(fri, 2);
  return { fri, sun, ps: c.parties.filter((p) => p.night_date >= fri && p.night_date <= sun && p.night_date >= c.today) };
}
function weekendGuide(c: Ctx): Guide | null {
  const { fri, sun, ps } = weekendNights(c);
  if (!ps.length) return null;
  const st = nightStats(ps);
  const vs = venueStats(ps, c.venues);
  const dates = [fri, addDays(fri, 1), sun].filter((d) => d >= c.today);
  const perDay = dates.map((d) => [d, ps.filter((p) => p.night_date === d)] as const);
  const hhs = c.bars.filter((b) => b.dealKnown && !b.doubt && b.windows.some((w) => w.days.includes('fri') || w.days.includes('sat') || w.days.includes('sun')));
  const sat = c.bars.filter((b) => b.windows.some((w) => w.days.includes('sat'))).length, sunN = c.bars.filter((b) => b.windows.some((w) => w.days.includes('sun'))).length;
  const THEME: Record<string, [string, string]> = { halloween: ['Halloween', '/parties/halloween'], nye: ["New Year's Eve", '/parties/new-years-eve'], thanksgiving: ['Thanksgiving', '/parties/thanksgiving-weekend'] };
  const themes = [...ps.reduce((m, p) => { for (const t of p.themes) if (THEME[t]) m.set(t, (m.get(t) ?? 0) + 1); return m; }, new Map<string, number>())];
  const range = `${nightDate(fri, { month: 'short', day: 'numeric' })} to ${nightDate(sun, { month: 'short', day: 'numeric' })}`;
  const cheap = ps.filter((p) => p.price_status === 'free' || (p.price_from !== null && p.price_from <= 25));
  return {
    slug: 'things-to-do-in-nyc-this-weekend', status: 'published', published: '2026-10-30', updated: '2026-10-30',
    title: `Things to Do in NYC This Weekend (${range})`, h1: `Things to do in NYC this weekend: ${range}`, short: 'This weekend in NYC', keyword: 'things to do in nyc this weekend',
    description: fit(`Things to do in NYC this weekend, ${range}: ${st.n} parties, the happy hours running Friday to Sunday and the cheap nights, updated every day.`),
    answer: `This weekend (${range}) we list ${st.n} parties in NYC: ${list(perDay.filter(([, x]) => x.length).map(([d, x]) => `${x.length} on ${WEEKDAY[weekday(d)]}`))}. ${themes.length ? `${cap(list(themes.map(([t, n]) => `${n} ${THEME[t][0]} ${n === 1 ? 'night' : 'nights'}`)))} among them. ` : ''}The biggest venue lineups are at ${list(vs.slice(0, 3).map((x) => x.v.name))}; ${cheap.length ? `${plural(cheap.length, 'night costs', 'nights cost')} $25 or less` : 'tickets vary'}, and ${hhs.length} bars run a happy hour from Friday to Sunday.`,
    intro: [
      `The weekend in NYC, from our own records: every party on the calendar from Friday to Sunday, the happy hours to start with, and the cheap nights.`,
    ].join('\n\n'),
    nights: bookable(ps, 8), nightsTitle: 'This weekend\'s nights to book', venues: vs.slice(0, 6).map((x) => x.v.id),
    sections: [
      ...perDay.filter(([, x]) => x.length).map(([d, x]) => {
        const s = nightStats(x), v = venueStats(x, c.venues);
        return { h2: `${WEEKDAY[weekday(d)]}, ${nightDate(d, { month: 'long', day: 'numeric' })}`, paras: [
          `${plural(x.length, 'party', 'parties')} at ${plural(v.length, 'venue')}${s.start !== null ? `, typically starting around ${clock(s.start)}` : ''}${s.prices.length ? `; tickets from ${money(s.low!)}` : ''}. ${s.genres.length ? `Most played: ${list(s.genres.slice(0, 3).map(([g]) => genreName(g).toLowerCase()))}.` : ''}`,
          `Picks from the busiest venues: ${list(v.slice(0, 4).map((y) => `${partyLink(y.nights[0])} at ${venueLink(y.v)}${y.nights[0].event_status === 'sold_out' ? ' (sold out)' : ` (${price(y.nights[0])})`}`))}. ${c.dates.has(d) ? `All of them: ${a(`/parties/date/${d}`, `parties on ${WEEKDAY[weekday(d)]}`)}.` : ''}`,
        ] };
      }),
      { h2: 'Start with a happy hour', paras: [
        `${sat} bars on our list run a happy hour on Saturday and ${sunN} on Sunday, more than you would guess. ${a('/blog/best-weekend-happy-hours-nyc', 'The best weekend happy hours')} has them cheapest first, and every party page lists the happy hours closest to the venue.`,
        `Free and cheap: ${cheap.length ? `${plural(cheap.length, 'night', 'nights')} this weekend cost $25 or less to get in` : 'few nights this weekend are cheap'}; see ${listLink(c, 'free', 'free parties')} and ${a('/blog/free-things-to-do-in-nyc-at-night', 'free things to do at night')}.`,
      ] },
      { h2: 'Before you go', paras: RULES(c) },
    ],
    faq: [
      { q: 'What is there to do in NYC this weekend?', a: `We list ${st.n} parties from ${range}, plus ${hhs.length} bars with a weekend happy hour. The full list is in the table on this page.` },
      { q: 'What are the best parties this weekend?', a: `The venues with the most nights this weekend are ${list(vs.slice(0, 3).map((x) => `${x.v.name} (${x.nights.length})`))}.` },
      ...(cheap.length ? [{ q: 'Are there cheap things to do this weekend?', a: `${plural(cheap.length, 'party costs', 'parties cost')} $25 or less to get in this weekend, and weekend happy hours run on both days.` }] : []),
      { q: 'How often is this updated?', a: 'The page is rebuilt every day from the ticket pages we have read, and nights that are over drop off.' },
    ],
    table: 'nights:weekend', tableTitle: 'Every party this weekend',
    method: `Computed on ${TODAY_LINE(c)} from the published nights on the site for ${range} and the happy hours bars list on their own sites, recomputed daily.`,
    related: [['Parties this weekend', '/parties/this-weekend'], ['Parties tonight', '/parties/tonight'], ['Weekend happy hours', '/blog/best-weekend-happy-hours-nyc'], ['NYC nightlife guide', '/blog/nyc-nightlife-guide']],
  };
}

// ---------- December ----------
const decemberYear = (c: Ctx) => c.today.slice(0, 4);
async function decemberGuide(c: Ctx): Promise<Guide | null> {
  const y = decemberYear(c);
  if (c.today > `${y}-12-31`) return null;
  const ps = c.parties.filter((p) => p.night_date.startsWith(`${y}-12`));
  if (!ps.length) return null;
  const { partyLists } = await import('./partyLists');
  const lists = await partyLists();
  const count = (slug: string) => lists.find((l) => l.slug === slug)?.parties.filter((p) => p.night_date.startsWith(`${y}-12`)).length ?? 0;
  const st = nightStats(ps);
  const vs = venueStats(ps, c.venues);
  const fridays = [...new Set(ps.map((p) => p.night_date))].filter((d) => [5, 6].includes(weekday(d))).map((d) => [d, ps.filter((p) => p.night_date === d).length] as const).sort((a2, b) => b[1] - a2[1]);
  const xmas = `${y}-12-25`, nye = `${y}-12-31`;
  const H: [string, string, number][] = [['christmas', 'Christmas and holiday parties', count('christmas')], ['hanukkah', 'Hanukkah parties', count('hanukkah')], ['santacon', 'SantaCon bar crawls', count('santacon')], ['new-years-eve', "New Year's Eve parties", count('new-years-eve')]];
  return {
    slug: 'things-to-do-in-nyc-in-december', status: 'published', published: '2026-10-30', updated: '2026-12-14',
    title: `Things to Do in NYC in December ${y}: Parties and Bars`, h1: `Things to do in NYC in December ${y}: the nights out, week by week`, short: 'December in NYC', keyword: 'things to do in nyc in december',
    description: fit(`Things to do in NYC in December ${y}: ${st.n} parties on sale so far, Christmas and New Year's Eve nights, holiday bars and happy hours, updated daily.`),
    answer: `December ${y} in NYC already has ${st.n} parties on sale on our list, with more added every week. Christmas falls on a ${WEEKDAY[weekday(xmas)]} and New Year's Eve on a ${WEEKDAY[weekday(nye)]}${count('new-years-eve') ? `, with ${count('new-years-eve')} New Year's Eve parties listed so far` : ''}. ${fridays.length ? `The busiest night so far is ${long(fridays[0][0])} (${fridays[0][1]} parties).` : ''}`,
    intro: [
      'December is one of the big months for going out in New York: office parties, holiday bars, friends home for the holidays and New Year\'s Eve at the end. This guide follows what is actually on sale, from the ticket pages we read, so it fills in as promoters announce their nights.',
      `For the holiday pop-up bars, see <a href="/blog/christmas-bars-nyc-2026">our Christmas bars guide</a>; for the last night of the year, <a href="/blog/new-years-eve-nyc-2026">our New Year's Eve guide</a>.`,
    ].join('\n\n'),
    nights: bookable(ps, 8), nightsTitle: 'December nights to book', venues: vs.slice(0, 6).map((x) => x.v.id),
    sections: [
      { h2: 'The holiday nights', paras: [
        [H.some(([, , n]) => n) ? `On our list for December so far: ${list(H.filter(([, , n]) => n).map(([slug, label, n]) => `${listLink(c, slug, label)} (${n})`))}.` : '', H.some(([, , n]) => !n) ? `${cap(list(H.filter(([, , n]) => !n).map(([slug, label]) => listLink(c, slug, label))))} have not gone on sale on our list yet; their pages fill in as they do.` : ''].filter(Boolean).join(' '),
        `Christmas Day is a ${WEEKDAY[weekday(xmas)]} this year; ${listLink(c, 'christmas-eve', 'Christmas Eve parties')} and ${listLink(c, 'christmas', 'holiday parties')} are listed as they go on sale. New Year's Eve is a ${WEEKDAY[weekday(nye)]}: ${a('/blog/new-years-eve-nyc-2026', 'our New Year\'s Eve guide')} has the nights by kind, and ${listLink(c, 'new-years-day', 'New Year\'s Day parties')} pick up after.`,
        `Holiday pop-up bars are in ${a('/blog/christmas-bars-nyc-2026', 'Christmas bars NYC')}.`,
      ] },
      { h2: 'Week by week', paras: [
        `The biggest weekend nights so far: ${list(fridays.slice(0, 5).map(([d, n]) => `${dateLink(c, d, short(d))} (${n})`))}. Date pages go live two weeks ahead; until then the nights are on the ${a('/parties', 'parties page')}.`,
        `The venues with the most December nights on sale are ${list(vs.slice(0, 5).map((x) => `${venueLink(x.v)} (${x.nights.length})`))}. ${a('/blog/best-clubs-in-nyc', 'The best clubs in NYC')} ranks them for the month ahead.`,
      ] },
      { h2: 'By sound', paras: [
        `December's most booked sounds so far: ${list(st.genres.slice(0, 6).map(([g, n]) => `${listLink(c, g, genreName(g).toLowerCase())} (${n})`))}.${st.prices.length ? ` Tickets start at ${money(st.low!)}; the typical lowest price is ${money(st.med!)}.` : ''}`,
      ] },
      { h2: 'Happy hours in the cold', paras: [
        `Happy hours keep running through the holidays, though a bar can change its hours around Christmas and New Year's: check the bar's page before you go. Start with ${a('/happy-hours/now', 'happy hours on right now')}, ${a('/blog/cheapest-happy-hours-nyc', 'the cheapest ones')} or, for a group, ${a('/blog/team-happy-hour-nyc', 'a team happy hour')} for the office party.`,
      ] },
      { h2: 'Before you go', paras: RULES(c) },
    ],
    faq: [
      { q: `What is there to do in NYC in December ${y}?`, a: `At night: ${st.n} parties are on sale for December on our list so far, including ${list(H.filter(([, , n]) => n).map(([, label, n]) => `${n} ${label.toLowerCase().replace(/^new year's/, "New Year's").replace(/^hanukkah/, 'Hanukkah').replace(/^christmas/, 'Christmas').replace(/santacon/i, 'SantaCon')}`))}.` },
      { q: `What day is Christmas ${y}?`, a: `${long(xmas)}.` },
      { q: `What day is New Year's Eve ${y}?`, a: `${long(nye)}.` },
      ...(fridays.length ? [{ q: 'Which December night has the most parties?', a: `So far, ${long(fridays[0][0])}, with ${fridays[0][1]} parties on our list.` }] : []),
    ],
    table: 'nights:december', tableTitle: `December ${y} nights on sale`,
    method: `Computed on ${TODAY_LINE(c)} from the published December nights on the site; holiday counts use the same rules as the holiday party pages. Recomputed daily, so the numbers grow as nights go on sale.`,
    related: [["New Year's Eve in NYC", '/blog/new-years-eve-nyc-2026'], ['Christmas bars', '/blog/christmas-bars-nyc-2026'], ['Christmas parties', '/parties/christmas'], ["New Year's Eve parties", '/parties/new-years-eve'], ['Things to do in January', '/blog/things-to-do-in-nyc-in-january'], ['Things to do in November', '/blog/things-to-do-in-nyc-in-november']],
  };
}

// ---------- January (Dec 14, 2026 weekly run) ----------
// The next month's guide, the December method: on Dec 14 January 2027 already had 165 published nights (30 on MLK
// weekend, 21 on New Year's Day), more than any month but December. Google is asked for "things to do in nyc in
// january" from December on, so the page goes up now and fills in daily. Up all year (a page in Google's list never
// leaves the site): it is about the next January, and the nights section shows once 20 or more are listed.
const januaryYear = (today: string) => String(Number(today.slice(0, 4)) + (today.slice(5, 7) === '01' ? 0 : 1));
const mlkDay = (y: number) => { const d = new Date(Date.UTC(y, 0, 1)); return addDays(d.toISOString().slice(0, 10), ((1 - d.getUTCDay() + 7) % 7) + 14); };
async function januaryGuide(c: Ctx): Promise<Guide | null> {
  const y = januaryYear(c.today), Y = Number(y);
  const ps = c.parties.filter((p) => p.night_date.startsWith(`${y}-01`));
  const on = ps.length >= 20;
  const mlk = mlkDay(Y), mlkSat = addDays(mlk, -2);
  const mlkNights = ps.filter((p) => p.night_date >= mlkSat && p.night_date <= mlk);
  const nyd = ps.filter((p) => p.night_date === `${y}-01-01`).length;
  const { attractions } = await import('./attractions');
  const att = attractions();
  // from the dates stated on each official site: holiday-season shows whose season ends in January (last chances),
  // and the ice rinks whose skating season covers the whole month. Winter opening hours (zoos, gardens) do not count.
  const ranged = att.map((x) => ({ x, r: seasonRange(x.hours_recurring) })).filter((o): o is { x: typeof att[number]; r: [string, string] } => !!o.r);
  const endsInJan = ranged.filter((o) => /seasonal/i.test(o.x.notes) && o.r[1] >= `${y}-01-02` && o.r[1] <= `${y}-01-31`)
    .sort((p, q) => p.r[1].localeCompare(q.r[1]) || p.x.name.localeCompare(q.x.name));
  const untilLate = ranged.filter((o) => /\brink\b/i.test(o.x.name) && o.r[0] <= `${y}-01-01` && o.r[1] >= `${y}-01-31`)
    .sort((p, q) => p.x.name.localeCompare(q.x.name));
  const season = [...untilLate, ...endsInJan];
  const st = nightStats(ps);
  const vs = venueStats(ps, c.venues);
  const weekends = [...new Set(ps.map((p) => p.night_date))].filter((d) => [5, 6].includes(weekday(d))).map((d) => [d, ps.filter((p) => p.night_date === d).length] as const).sort((a2, b) => b[1] - a2[1]);
  const aLink = (x: typeof att[number]) => a(x.path, x.name);
  const rangeEnd = (r: [string, string]) => (r[1].slice(0, 4) === y ? short(r[1]) : `${short(r[1])}, ${r[1].slice(0, 4)}`);
  return {
    slug: 'things-to-do-in-nyc-in-january', status: 'published', published: '2026-12-14', updated: '2026-12-21',
    title: `Things to Do in NYC in January ${y}: Parties, MLK Weekend`, h1: `Things to do in NYC in January ${y}: the nights out, MLK weekend and the winter sights`, short: 'January in NYC', keyword: 'things to do in nyc in january',
    description: fit(on ? `Things to do in NYC in January ${y}: ${st.n} parties on sale so far, ${mlkNights.length} on MLK weekend, skating, the last holiday shows and happy hours, updated daily.`
      : `Things to do in NYC in January ${y}: MLK weekend, skating, the last holiday shows and the parties as they go on sale, updated daily.`),
    answer: [on ? `January ${y} in NYC already has ${st.n} parties on sale on our list, with more added every week.` : `January ${y} parties are added here as they go on sale.`,
      `Martin Luther King Jr. Day is ${long(mlk)}, so ${short(mlkSat)} to ${short(mlk)} is a long weekend${mlkNights.length ? ` with ${plural(mlkNights.length, 'party', 'parties')} listed so far` : ''}.`,
      on && weekends.length ? `The busiest night so far is ${long(weekends[0][0])} (${weekends[0][1]} parties).` : '',
      endsInJan.length ? `${plural(endsInJan.length, 'holiday show ends', 'holiday shows end')} ${endsInJan.length === 1 ? 'its' : 'their'} season in early January, per ${endsInJan.length === 1 ? 'its' : 'their'} own site${endsInJan.length === 1 ? '' : 's'}: ${list(endsInJan.map((o) => `${o.x.name} (to ${short(o.r[1])})`))}.` : ''].filter(Boolean).join(' '),
    intro: [
      `January is the quiet month after the holidays, which is what makes it good for going out: shorter lines, the long MLK weekend in the middle${untilLate.length ? ', and skating still on' : ''}. This guide follows what is actually on sale, from the ticket pages we read, so it fills in as promoters announce their nights.`,
      `The attraction dates come from each place's official site, with the date we read them on its page.`,
    ].join('\n\n'),
    ...(on ? { nights: bookable(ps, 8), nightsTitle: 'January nights to book', venues: vs.slice(0, 6).map((x) => x.v.id) } : {}),
    sections: [
      { h2: 'MLK weekend and the first nights of the year', paras: [
        `Martin Luther King Jr. Day is ${long(mlk)}. ${mlkNights.length ? `From ${short(mlkSat)} to ${short(mlk)} we list ${plural(mlkNights.length, 'party', 'parties')}: ${list([mlkSat, addDays(mlkSat, 1), mlk].map((d) => [d, mlkNights.filter((p) => p.night_date === d).length] as const).filter(([, n]) => n).map(([d, n]) => `${n} on ${WEEKDAY[weekday(d)]}`))}. The full list is on ${listLink(c, 'mlk-weekend', 'MLK weekend parties')}, and the plan for the whole long weekend on ${a('/blog/mlk-weekend-nyc', 'MLK weekend in NYC')}.` : `Its parties are listed on ${listLink(c, 'mlk-weekend', 'MLK weekend parties')} as they go on sale.`}`,
        `${nyd ? `New Year's Day has ${plural(nyd, 'party', 'parties')} on ${listLink(c, 'new-years-day', "New Year's Day parties")}. ` : ''}The attractions that close on Jan 1 are on ${a('/blog/whats-open-on-new-years-day-nyc', "what's open on New Year's Day")}.`,
      ] },
      ...(on ? [{ h2: 'Week by week', paras: [
        `The biggest weekend nights so far: ${list(weekends.slice(0, 5).map(([d, n]) => `${dateLink(c, d, short(d))} (${n})`))}. Date pages go live two weeks ahead; until then the nights are on the ${a('/parties', 'parties page')}.`,
        `The venues with the most January nights on sale are ${list(vs.slice(0, 5).map((x) => `${venueLink(x.v)} (${x.nights.length})`))}. ${a('/blog/best-clubs-in-nyc', 'The best clubs in NYC')} ranks them for the month ahead.`,
        st.genres.length ? `January's most booked sounds so far: ${list(st.genres.slice(0, 6).map(([g, n]) => `${listLink(c, g, genreName(g).toLowerCase())} (${n})`))}.${st.prices.length ? ` Tickets start at ${money(st.low!)}; the typical lowest price is ${money(st.med!)}.` : ''}` : '',
      ].filter(Boolean) }] : []),
      ...(season.length ? [{ h2: 'Skating and the last holiday shows', paras: [
        untilLate.length ? `${untilLate.length === 1 ? 'This rink gives a skating season' : 'These rinks give skating seasons'} on ${untilLate.length === 1 ? 'its' : 'their'} official site${untilLate.length === 1 ? '' : 's'} that ${untilLate.length === 1 ? 'covers' : 'cover'} all of January: ${untilLate.map((o) => `${aLink(o.x)} (to ${rangeEnd(o.r)})`).join('; ')}.` : '',
        endsInJan.length ? `These holiday shows end their season in January, per their own sites, so the first days of the month are the last chance: ${endsInJan.map((o) => `${aLink(o.x)} (to ${rangeEnd(o.r)})`).join('; ')}.` : '',
        `Season dates can change and some run on select days only: check each page for the day's hours. See ${a('/attractions', 'all NYC attractions')} for the rest.`,
      ].filter(Boolean) }] : []),
      { h2: 'Happy hours in the cold', paras: [
        `Happy hours run through January as usual. Start with ${a('/happy-hours/now', 'happy hours on right now')}, ${a('/blog/cheapest-happy-hours-nyc', 'the cheapest ones')} or ${a('/happy-hours/neighborhoods', 'happy hours by neighborhood')}.`,
      ] },
      { h2: 'Before you go', paras: RULES(c) },
    ],
    faq: [
      { q: `What is there to do in NYC in January ${y}?`, a: on ? `At night: ${st.n} parties are on sale for January on our list so far, ${mlkNights.length} of them on MLK weekend. By day: ${season.length ? `${list(season.slice(0, 3).map((o) => o.x.name))}, plus ` : ''}the museums and sights on ${a('/attractions', 'our attractions page')}.` : `MLK weekend (${short(mlkSat)} to ${short(mlk)}), the winter sights and the parties as they go on sale.` },
      { q: `When is MLK Day ${y}?`, a: `${long(mlk)}, ${y}. The long weekend runs from ${long(mlkSat)}.` },
      ...(on && weekends.length ? [{ q: 'Which January night has the most parties?', a: `So far, ${long(weekends[0][0])}, with ${weekends[0][1]} parties on our list.` }] : []),
      ...(untilLate.length ? [{ q: 'Is ice skating open in January?', a: `Yes: per ${untilLate.length === 1 ? 'its' : 'their'} own site${untilLate.length === 1 ? '' : 's'}, ${list(untilLate.map((o) => `${o.x.name}'s season runs to ${rangeEnd(o.r)}`))}. Check the page for the day's hours before you go.` }] : []),
      ...(endsInJan.length ? [{ q: 'Which holiday shows are still on in January?', a: `Per their own sites: ${list(endsInJan.map((o) => `${o.x.name} (to ${short(o.r[1])})`))}.` }] : []),
      { q: 'How often is this updated?', a: 'Every day: nights are added as they go on sale, and nights that are over drop off.' },
    ],
    ...(on ? { table: 'nights:january', tableTitle: `January ${y} nights on sale` } : {}),
    method: `Computed on ${TODAY_LINE(c)} from the published January nights on the site, MLK Day as the third Monday of January, and the season dates stated on each attraction's official site. Recomputed daily, so the numbers grow as nights go on sale.`,
    related: [['MLK weekend in NYC', '/blog/mlk-weekend-nyc'], ['Things to do in February', '/blog/things-to-do-in-nyc-in-february'], ['MLK weekend parties', '/parties/mlk-weekend'], ["New Year's Day parties", '/parties/new-years-day'], ["What's open on New Year's Day", '/blog/whats-open-on-new-years-day-nyc'], ['NYC attractions', '/attractions'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc']],
  };
}

// ---------- February (Dec 21, 2026 weekly run) ----------
// 91 February nights were on sale on Dec 21, 20 of them on the long weekend (Fri Feb 12 to Presidents' Day, Mon
// Feb 15, 2027, with Valentine's Day on the Sunday). The month guide follows the January method: the nights on sale,
// the holiday weekend computed from the calendar, the rinks whose own sites give a season through February.
const februaryYear = (today: string) => String(Number(today.slice(0, 4)) + (Number(today.slice(5, 7)) <= 2 ? 0 : 1));
const presidentsDay = (y: number) => { const d = new Date(Date.UTC(y, 1, 1)); return addDays(d.toISOString().slice(0, 10), ((1 - d.getUTCDay() + 7) % 7) + 14); };
async function februaryGuide(c: Ctx): Promise<Guide | null> {
  const y = februaryYear(c.today), Y = Number(y);
  const ps = c.parties.filter((p) => p.night_date.startsWith(`${y}-02`));
  const on = ps.length >= 20;
  const pres = presidentsDay(Y), fri = addDays(pres, -3), vday = `${y}-02-14`;
  const long3 = ps.filter((p) => p.night_date >= fri && p.night_date <= pres);
  const vInside = vday >= fri && vday <= pres;
  const vNights = ps.filter((p) => p.night_date === vday || /valentine|galentine/i.test(p.title)).length;
  const { attractions } = await import('./attractions');
  const att = attractions();
  const rinks = att.map((x) => ({ x, r: seasonRange(x.hours_recurring) })).filter((o): o is { x: typeof att[number]; r: [string, string] } => !!o.r && /\brink\b/i.test(o.x.name) && o.r[0] <= `${y}-02-01` && o.r[1] >= pres)
    .sort((p, q) => p.x.name.localeCompare(q.x.name));
  const st = nightStats(ps);
  const vs = venueStats(ps, c.venues);
  const weekends = [...new Set(ps.map((p) => p.night_date))].filter((d) => [5, 6].includes(weekday(d))).map((d) => [d, ps.filter((p) => p.night_date === d).length] as const).sort((a2, b) => b[1] - a2[1]);
  const aLink = (x: typeof att[number]) => a(x.path, x.name);
  const rangeEnd = (r: [string, string]) => (r[1].slice(0, 4) === y ? short(r[1]) : `${short(r[1])}, ${r[1].slice(0, 4)}`);
  const days = [fri, addDays(fri, 1), addDays(fri, 2), pres];
  const nightsLine = list(days.map((d) => [d, long3.filter((p) => p.night_date === d).length] as const).filter(([, n]) => n).map(([d, n]) => `${n} on ${WEEKDAY[weekday(d)]}`));
  return {
    slug: 'things-to-do-in-nyc-in-february', status: 'published', published: '2026-12-21', updated: '2026-12-21',
    title: `Things to Do in NYC in February ${y}: Presidents' Day`, h1: `Things to do in NYC in February ${y}: the nights out, Presidents' Day weekend and Valentine's Day`, short: 'February in NYC', keyword: 'things to do in nyc in february',
    description: fit(on ? `Things to do in NYC in February ${y}: ${st.n} parties on sale so far, ${long3.length} on Presidents' Day weekend${vInside ? " (Valentine's Day is the Sunday)" : ''}, skating and happy hours, updated daily.`
      : `Things to do in NYC in February ${y}: Presidents' Day weekend, Valentine's Day, skating and the parties as they go on sale, updated daily.`),
    answer: [on ? `February ${y} in NYC already has ${st.n} parties on sale on our list, with more added every week.` : `February ${y} parties are added here as they go on sale.`,
      `Presidents' Day is ${long(pres)}, so ${short(fri)} to ${short(pres)} is a long weekend${long3.length ? ` with ${plural(long3.length, 'party', 'parties')} listed so far` : ''}${vInside ? `, and Valentine's Day falls on its ${WEEKDAY[weekday(vday)]}` : ''}.`,
      on && weekends.length ? `The busiest night so far is ${long(weekends[0][0])} (${weekends[0][1]} parties).` : ''].filter(Boolean).join(' '),
    intro: [
      `February is short, cold and better for going out than it looks: the Presidents' Day long weekend, Valentine's Day${rinks.length ? ', and skating still on' : ''}. This guide follows what is actually on sale, from the ticket pages we read, so it fills in as promoters announce their nights.`,
      `The rink dates come from each place's official site, with the date we read them on its page.`,
    ].join('\n\n'),
    ...(on ? { nights: bookable(ps, 8), nightsTitle: 'February nights to book', venues: vs.slice(0, 6).map((x) => x.v.id) } : {}),
    sections: [
      { h2: `Presidents' Day weekend${vInside ? " and Valentine's Day" : ''}`, paras: [
        `Presidents' Day is ${long(pres)} (the third Monday of February). ${long3.length ? `From ${short(fri)} to ${short(pres)} we list ${plural(long3.length, 'party', 'parties')}: ${nightsLine}.` : 'Its nights are added here as they go on sale.'}`,
        `Valentine's Day is ${long(vday)}${vInside ? ', inside the long weekend' : ''}. ${vNights ? `${plural(vNights, 'party is', 'parties are')} on that night or billed for it on ${listLink(c, 'valentines-day', "Valentine's Day parties")}.` : `Its parties are listed on ${listLink(c, 'valentines-day', "Valentine's Day parties")} as they go on sale.`}`,
      ] },
      ...(on ? [{ h2: 'Week by week', paras: [
        `The biggest weekend nights so far: ${list(weekends.slice(0, 5).map(([d, n]) => `${dateLink(c, d, short(d))} (${n})`))}. Date pages go live two weeks ahead; until then the nights are on the ${a('/parties', 'parties page')}.`,
        vs.length ? `The venues with the most February nights on sale are ${list(vs.slice(0, 5).map((x) => `${venueLink(x.v)} (${x.nights.length})`))}. ${a('/blog/best-clubs-in-nyc', 'The best clubs in NYC')} ranks them for the month ahead.` : '',
        st.genres.length ? `February's most booked sounds so far: ${list(st.genres.slice(0, 6).map(([g, n]) => `${listLink(c, g, genreName(g).toLowerCase())} (${n})`))}.${st.prices.length ? ` Tickets start at ${money(st.low!)}; the typical lowest price is ${money(st.med!)}.` : ''}` : '',
      ].filter(Boolean) }] : []),
      ...(rinks.length ? [{ h2: 'Skating', paras: [
        `${rinks.length === 1 ? 'This rink gives a skating season' : 'These rinks give skating seasons'} on ${rinks.length === 1 ? 'its' : 'their'} official site${rinks.length === 1 ? '' : 's'} that ${rinks.length === 1 ? 'runs' : 'run'} past Presidents' Day: ${rinks.map((o) => `${aLink(o.x)} (to ${rangeEnd(o.r)})`).join('; ')}. Check each page for the day's hours; see ${a('/attractions', 'all NYC attractions')} for the rest.`,
      ] }] : []),
      { h2: 'Happy hours in the cold', paras: [
        `Happy hours run through February as usual. Start with ${a('/happy-hours/now', 'happy hours on right now')}, ${a('/blog/cheapest-happy-hours-nyc', 'the cheapest ones')} or ${a('/happy-hours/monday', 'Monday happy hours')} for the holiday.`,
      ] },
      { h2: 'Before you go', paras: RULES(c) },
    ],
    faq: [
      { q: `What is there to do in NYC in February ${y}?`, a: on ? `At night: ${st.n} parties are on sale for February on our list so far, ${long3.length} of them on Presidents' Day weekend. By day: ${rinks.length ? `skating at ${list(rinks.slice(0, 3).map((o) => o.x.name))}, plus ` : ''}the museums and sights on our attractions page.` : `Presidents' Day weekend (${short(fri)} to ${short(pres)}), Valentine's Day and the parties as they go on sale.` },
      { q: `When is Presidents' Day ${y}?`, a: `${long(pres)}, ${y}. The long weekend runs from ${long(fri)}.` },
      { q: `What day is Valentine's Day ${y}?`, a: `${long(vday)}${vInside ? `, the ${WEEKDAY[weekday(vday)]} of the Presidents' Day long weekend` : ''}.` },
      ...(on && weekends.length ? [{ q: 'Which February night has the most parties?', a: `So far, ${long(weekends[0][0])}, with ${weekends[0][1]} parties on our list.` }] : []),
      { q: 'How often is this updated?', a: 'Every day: nights are added as they go on sale, and nights that are over drop off.' },
    ],
    ...(on ? { table: 'nights:february', tableTitle: `February ${y} nights on sale` } : {}),
    method: `Computed on ${TODAY_LINE(c)} from the published February nights on the site, Presidents' Day as the third Monday of February (the weekend from the Friday before), and the season dates stated on each rink's official site. Recomputed daily, so the numbers grow as nights go on sale.`,
    related: [["Valentine's Day parties", '/parties/valentines-day'], ['Things to do in January', '/blog/things-to-do-in-nyc-in-january'], ['MLK weekend in NYC', '/blog/mlk-weekend-nyc'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc'], ['NYC attractions', '/attractions']],
  };
}

// ---------- Thanksgiving Day: what is open (Nov 16, 2026 weekly run) ----------
// ChatGPT sends holiday questions to holiday pages (the Halloween guide: 89 landings in 28 days). The weekend's
// parties already have a guide (thanksgiving-weekend-nyc-2026, keyword "thanksgiving weekend nyc"); this one answers
// the day itself from the attractions' own stated hours: which say they close on Thanksgiving Day, and which
// holiday-season ones have 2026 dates that include it. The nights around it link to the party pages.
const thanksgivingDay = (y: number) => { const d = new Date(Date.UTC(y, 10, 1)); return addDays(d.toISOString().slice(0, 10), ((4 - d.getUTCDay() + 7) % 7) + 21); };
const MON: Record<string, string> = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };
/** the first "Nov 21, 2026-Jan 3, 2027" style range of a schedule, as ISO dates (null when there is none) */
function seasonRange(h: string): [string, string] | null {
  const m = h.match(/^(?:[A-Za-z ]*?)\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* (\d{1,2}), (\d{4})\s*-\s*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* (\d{1,2}), (\d{4})/);
  if (!m) return null;
  const iso = (mo: string, d: string, y: string) => `${y}-${MON[mo]}-${d.padStart(2, '0')}`;
  return [iso(m[1], m[2], m[3]), iso(m[4], m[5], m[6])];
}
/** the Thanksgiving this page is about: this year's until its Sunday is over, then next year's */
const thanksgivingNext = (today: string) => { const y = Number(today.slice(0, 4)), d = thanksgivingDay(y); return today > addDays(d, 3) ? thanksgivingDay(y + 1) : d; };
// Nov 30: the page used to return null after the holiday, which took a URL in Google's list off the site and broke
// every build for a day and a half (two posts link to it). It now stays up all year: out of season it answers what
// closes on the day, for the next Thanksgiving, and the nights return as they go on sale (`on`: 10 or more listed).
async function thanksgivingGuide(c: Ctx): Promise<Guide | null> {
  const day = thanksgivingNext(c.today), y = Number(day.slice(0, 4)), eve = addDays(day, -1), sun = addDays(day, 3);
  const ps = c.parties.filter((p) => p.night_date >= eve && p.night_date <= sun);
  const on = ps.length >= 10;
  const { attractions } = await import('./attractions');
  const att = attractions();
  // "closed Thanksgiving" in the stated hours or in the official-page note we keep with them
  const shut = (x: typeof att[number]) => /closed[^;.]*thanksgiving|thanksgiving[^;.]*closed/i.test(`${x.hours_recurring} ${x.notes}`);
  const closed = att.filter(shut).sort((p, q) => p.name.localeCompare(q.name));
  if (!on && closed.length < 5) return null;
  const season = att.filter((x) => /seasonal 2026/i.test(x.notes)).map((x) => ({ x, r: seasonRange(x.hours_recurring) }))
    .filter((o): o is { x: typeof att[number]; r: [string, string] } => !!o.r && o.r[0] <= sun && o.r[1] >= eve).map((o) => o.x).sort((p, q) => p.name.localeCompare(q.name));
  const seasonShut = season.filter(shut), select = season.filter((x) => /dates only|select dates/i.test(x.hours_recurring));
  const nights = [eve, day, addDays(day, 1), addDays(day, 2), sun].map((d) => [d, ps.filter((p) => p.night_date === d)] as const);
  const busiest = [...nights].sort((p, q) => q[1].length - p[1].length)[0];
  const st = nightStats(ps);
  const vs = venueStats(ps, c.venues);
  const aLink = (x: typeof att[number]) => a(x.path, x.name);
  return {
    slug: 'whats-open-on-thanksgiving-nyc', status: 'published', published: '2026-11-16', updated: '2026-11-30',
    title: on ? `What's Open on Thanksgiving in NYC ${y}: Sights and Nights` : `What's Open on Thanksgiving in NYC ${y}: What Closes`,
    h1: on ? `What's open on Thanksgiving in NYC ${y}: what closes, what is in season, and the nights around it` : `What's open on Thanksgiving in NYC ${y}: the attractions that close on the day`, short: 'Open on Thanksgiving', keyword: "what's open on thanksgiving in nyc",
    description: fit(on ? `What's open on Thanksgiving in NYC ${y}: ${closed.length} attractions that say they close that day, ${season.length} holiday sights in season that weekend, and ${st.n} parties around it.`
      : `What's open on Thanksgiving in NYC ${y}: ${closed.length} attractions that say on their own sites that they close on Thanksgiving Day, ${long(day)}.`),
    answer: [`Thanksgiving is ${long(day)}${on ? '' : `, ${y}`}.`, closed.length ? `${closed.length === 1 ? '1 attraction says on its own site that it closes' : `${closed.length} attractions say on their own sites that they close`} that day, among them ${list(closed.slice(0, 4).map((x) => x.name))}.` : '', season.length ? `${season.length === 1 ? '1 holiday-season attraction is' : `${season.length} holiday-season attractions are`} in season that weekend, such as ${list(season.slice(0, 3).map((x) => x.name))}; check each for the day itself.` : '', on ? `Around it we list ${st.n} parties from Thanksgiving Eve to Sunday: ${list(nights.filter(([, n]) => n.length).map(([d, n]) => `${n.length} on ${WEEKDAY[weekday(d)]}`))}.` : `The parties around it, from Thanksgiving Eve (${long(eve)}) to the Sunday after, are listed here as they go on sale.`].filter(Boolean).join(' '),
    intro: [
      on ? 'Thanksgiving Day is the one day many New York museums and zoos close, while the holiday-season sights are already up. This page answers what is open from what each place says on its own site, and lists the nights out around the holiday, from the big Wednesday before to the weekend after.'
        : 'Thanksgiving Day is the one day many New York museums and zoos close. This page answers what closes from what each place says on its own site; the nights out around the holiday are added as they go on sale.',
      `The parties come from the ticket pages we read; the attraction hours from each place's official site, with the date we read them on its page.`,
    ].join('\n\n'),
    ...(on ? { nights: bookable(ps, 6), nightsTitle: 'Nights out around Thanksgiving', venues: vs.slice(0, 6).map((x) => x.v.id) } : {}),
    sections: [
      ...(!on ? [] : [{ h2: 'The nights around Thanksgiving', paras: [
        nights.map(([d, n]) => `${dateLink(c, d, long(d))}: ${n.length ? plural(n.length, 'party', 'parties') : 'no parties listed yet'}${d === eve ? ` (${listLink(c, 'thanksgiving-eve', 'Thanksgiving Eve parties')})` : ''}.`).join(' '),
        `${busiest[1].length ? `The busiest night is ${long(busiest[0])}, with ${busiest[1].length}.` : ''} ${vs.length ? `The venues with the most nights that weekend are ${list(vs.slice(0, 4).map((x) => `${venueLink(x.v)} (${x.nights.length})`))}.` : ''} Every night is on ${listLink(c, 'thanksgiving-weekend', 'Thanksgiving weekend parties')}; for a plan, see ${a('/blog/thanksgiving-eve-nyc-2026', 'Thanksgiving Eve in NYC')} and ${a('/blog/thanksgiving-weekend-nyc-2026', 'Thanksgiving weekend in NYC')}.`.trim(),
        st.genres.length ? `The sounds with the most nights: ${list(st.genres.slice(0, 5).map(([g, n]) => `${listLink(c, g, genreName(g).toLowerCase())} (${n})`))}.${st.prices.length ? ` Tickets start at ${money(st.low!)}; the typical lowest price is ${money(st.med!)}.` : ''}` : '',
      ].filter(Boolean) }]),
      ...(season.length ? [{ h2: 'Holiday sights in season Thanksgiving weekend', paras: [
        `These holiday-season attractions have 2026 dates that span Thanksgiving weekend, read on their official sites: ${list(season.map(aLink))}.${seasonShut.length ? ` ${list(seasonShut.map((x) => x.name))} ${seasonShut.length === 1 ? 'says it closes' : 'say they close'} on Thanksgiving Day itself.` : ''}${select.length ? ` ${list(select.map((x) => x.name))} ${select.length === 1 ? 'runs' : 'run'} on select dates only.` : ''} Check each page for the exact days and times.`,
        `For skating, ${list(att.filter((x) => /rink/i.test(x.id)).map(aLink))} are in season; their pages have the hours. See ${a('/attractions', 'all NYC attractions')} for the rest.`,
      ] }] : []),
      ...(closed.length ? [{ h2: 'What closes on Thanksgiving Day', paras: [
        `These attractions say on their own sites that they close on Thanksgiving Day: ${closed.map(aLink).join('; ')}. A place that is not on this list may still close or change its hours for the holiday: check its official site before you go.`,
      ] }] : []),
      { h2: 'Before you go', paras: RULES(c) },
    ],
    faq: [
      { q: `When is Thanksgiving ${y}?`, a: `${long(day)}. Thanksgiving Eve is ${long(eve)}.` },
      ...(season.length ? [{ q: 'Which holiday sights are on Thanksgiving weekend?', a: `${list(season.slice(0, 6).map((x) => x.name))} are in season that weekend, per their official sites${seasonShut.length ? `; ${list(seasonShut.map((x) => x.name))} ${seasonShut.length === 1 ? 'closes' : 'close'} on Thanksgiving Day itself` : ''}. Check each for the day's hours.` }] : []),
      ...(on ? [{ q: 'Are there parties on Thanksgiving weekend?', a: `Yes: we list ${st.n} parties from ${short(eve)} to ${short(sun)}, most of them on Wednesday, Friday and Saturday. The full list is in the table on this page.` }] : []),
      ...(on && nights[0][1].length ? [{ q: 'How many parties are there on Thanksgiving Eve?', a: `${plural(nights[0][1].length, 'party', 'parties')} on our list for ${long(eve)}, from the ticket pages we read.` }] : []),
      ...(closed.length ? [{ q: 'Which NYC attractions are closed on Thanksgiving?', a: `On their own sites, ${list(closed.slice(0, 8).map((x) => x.name))}${closed.length > 8 ? ` and ${closed.length - 8} more` : ''} say they close on Thanksgiving Day.` }] : []),
      { q: 'How often is this updated?', a: 'Every day: nights are added as they go on sale, and attraction hours carry the date we read them.' },
    ],
    ...(on ? { table: 'nights:thanksgiving', tableTitle: `Every party from ${short(eve)} to ${short(sun)}` } : {}),
    method: `Computed on ${TODAY_LINE(c)} from the attraction hours read on each official site ("closed Thanksgiving" in the stated hours or the official-page note; season dates that span the weekend) and the published nights on the site for ${short(eve)} to ${short(sun)}. Recomputed daily.`,
    related: [['Thanksgiving weekend in NYC', '/blog/thanksgiving-weekend-nyc-2026'], ['Thanksgiving Eve in NYC', '/blog/thanksgiving-eve-nyc-2026'], ['Thanksgiving Eve parties', '/parties/thanksgiving-eve'], ['NYC attractions', '/attractions'], ['Things to do in December', '/blog/things-to-do-in-nyc-in-december']],
  };
}

// ---------- Christmas Day: what is open (Nov 23, 2026 weekly run) ----------
// The Thanksgiving page answered "what's open" from each attraction's own stated hours; Christmas is the other day
// most NYC museums and zoos close, and 23 live attractions state something about it. Same method: "closed ...
// Christmas / Dec 25" (or "except ... Christmas") in the stated hours or the official-page note; early closings on
// Christmas Eve; holiday-season sights whose 2026 dates span Christmas Day. The nights from Christmas Eve to the
// Sunday after link to the party pages. Shown from 45 days before, with at least 10 nights listed.
const XMAS_SHUT = /(?:closed|except)[^;.]*(?:christmas(?! eve)|dec(?:ember)? 25)/i;
const XMAS_EVE_EARLY = /early clos[^;.]*(?:christmas eve|dec(?:ember)? 24)/i;
const christmasNext = (today: string) => { const y = Number(today.slice(0, 4)); return today > `${y}-12-25` ? `${y + 1}-12-25` : `${y}-12-25`; };
async function christmasGuide(c: Ctx): Promise<Guide | null> {
  // all year (Nov 30, as the Thanksgiving page): after Christmas Day the page is about next year's, and out of season
  // it answers what closes on the day; the nights return once 10 or more are listed (`on`)
  const day = christmasNext(c.today), y = Number(day.slice(0, 4)), eve = addDays(day, -1);
  const end = addDays(day, (7 - weekday(day)) % 7 || 7); // the Sunday after (or a week on, when Christmas is a Sunday)
  const ps = c.parties.filter((p) => p.night_date >= eve && p.night_date <= end);
  const on = ps.length >= 10;
  const { attractions } = await import('./attractions');
  const att = attractions();
  const text = (x: typeof att[number]) => `${x.hours_recurring} ${x.notes}`;
  const closed = att.filter((x) => XMAS_SHUT.test(text(x))).sort((p, q) => p.name.localeCompare(q.name));
  const early = att.filter((x) => XMAS_EVE_EARLY.test(text(x))).sort((p, q) => p.name.localeCompare(q.name));
  const season = att.filter((x) => /seasonal 2026/i.test(x.notes)).map((x) => ({ x, r: seasonRange(x.hours_recurring) }))
    .filter((o): o is { x: typeof att[number]; r: [string, string] } => !!o.r && o.r[0] <= day && o.r[1] >= day && !XMAS_SHUT.test(text(o.x)))
    .map((o) => o.x).sort((p, q) => p.name.localeCompare(q.name));
  const select = season.filter((x) => /dates only|select dates/i.test(x.hours_recurring));
  if (closed.length < 5) return null;
  const days: string[] = []; for (let d = eve; d <= end; d = addDays(d, 1)) days.push(d);
  const nights = days.map((d) => [d, ps.filter((p) => p.night_date === d)] as const);
  const busiest = [...nights].sort((p, q) => q[1].length - p[1].length)[0];
  const onEve = nights[0][1].length, onDay = nights[1][1].length;
  const st = nightStats(ps);
  const vs = venueStats(ps, c.venues);
  const aLink = (x: typeof att[number]) => a(x.path, x.name);
  return {
    slug: 'whats-open-on-christmas-nyc', status: 'published', published: '2026-11-23', updated: '2026-11-30',
    title: on ? `What's Open on Christmas in NYC ${y}: Sights and Nights` : `What's Open on Christmas in NYC ${y}: What Closes`,
    h1: on ? `What's open on Christmas in NYC ${y}: what closes, what stays in season, and the nights around it` : `What's open on Christmas in NYC ${y}: the attractions that close on the day`, short: 'Open on Christmas', keyword: "what's open on christmas in nyc",
    description: fit(on ? `What's open on Christmas in NYC ${y}: ${closed.length} attractions that say they close on Christmas Day, ${season.length} holiday sights still in season, and ${st.n} parties around it.`
      : `What's open on Christmas in NYC ${y}: ${closed.length} attractions that say on their own sites that they close on Christmas Day, ${long(day)}.`),
    answer: [`Christmas Day is ${long(day)}${on ? '' : `, ${y}`}.`,
      `${closed.length} attractions say on their own sites that they close that day, among them ${list(closed.slice(0, 4).map((x) => x.name))}.`,
      season.length ? `${season.length === 1 ? '1 holiday-season attraction has' : `${season.length} holiday-season attractions have`} 2026 dates that include Christmas Day, such as ${list(season.slice(0, 3).map((x) => x.name))}; check each for the day's hours.` : '',
      on ? `From Christmas Eve to ${WEEKDAY[weekday(end)]} we list ${st.n} parties: ${list(nights.filter(([, n]) => n.length).map(([d, n]) => `${n.length} on ${WEEKDAY[weekday(d)]}`))}.` : `The parties around it, from Christmas Eve (${long(eve)}) to the weekend after, are listed here as they go on sale.`].filter(Boolean).join(' '),
    intro: [
      on ? 'Christmas Day is the day most New York museums, zoos and gardens close, and the Statue of Liberty ferry does not run. This page answers what is open from what each place says on its own site, and lists the nights out from Christmas Eve to the weekend after.'
        : 'Christmas Day is the day most New York museums, zoos and gardens close, and the Statue of Liberty ferry does not run. This page answers what closes from what each place says on its own site; the nights out around the holiday are added as they go on sale.',
      `The parties come from the ticket pages we read; the attraction hours from each place's official site, with the date we read them on its page.`,
    ].join('\n\n'),
    ...(on ? { nights: bookable(ps, 6), nightsTitle: 'Nights out around Christmas', venues: vs.slice(0, 6).map((x) => x.v.id) } : {}),
    sections: [
      { h2: 'What closes on Christmas Day', paras: [
        `These attractions say on their own sites that they close on Christmas Day (or do not run that day): ${closed.map(aLink).join('; ')}.`,
        `${early.length ? `${list(early.map((x) => x.name))} ${early.length === 1 ? 'says it closes' : 'say they close'} early on Christmas Eve. ` : ''}A place that is not on this list may still close or change its hours for the holiday: check its official site before you go.`,
      ] },
      ...(season.length ? [{ h2: 'Holiday sights in season on Christmas Day', paras: [
        `These holiday-season attractions have 2026 dates that include Christmas Day, read on their official sites: ${list(season.map(aLink))}.${select.length ? ` ${list(select.map((x) => x.name))} ${select.length === 1 ? 'runs' : 'run'} on select dates only.` : ''} Their dates span the holiday, but a season can still skip the day itself: check each page for Christmas hours.`,
        `See ${a('/attractions', 'all NYC attractions')} for the rest, and ${a('/blog/things-to-do-in-nyc-in-december', 'things to do in NYC in December')} for the month.`,
      ] }] : []),
      ...(!on ? [] : [{ h2: 'The nights around Christmas', paras: [
        nights.map(([d, n]) => `${dateLink(c, d, long(d))}: ${n.length ? plural(n.length, 'party', 'parties') : 'no parties listed yet'}${d === eve ? ` (${listLink(c, 'christmas-eve', 'Christmas Eve parties')})` : ''}.`).join(' '),
        `${busiest[1].length ? `The busiest night so far is ${long(busiest[0])}, with ${busiest[1].length}.` : ''} ${vs.length ? `The venues with the most nights are ${list(vs.slice(0, 4).map((x) => `${venueLink(x.v)} (${x.nights.length})`))}.` : ''} Holiday nights across December are on ${listLink(c, 'christmas', 'Christmas and holiday parties')}; holiday bars are in ${a('/blog/christmas-bars-nyc-2026', 'our Christmas bars guide')}.`.trim(),
        st.genres.length ? `The sounds with the most nights: ${list(st.genres.slice(0, 5).map(([g, n]) => `${listLink(c, g, genreName(g).toLowerCase())} (${n})`))}.${st.prices.length ? ` Tickets start at ${money(st.low!)}; the typical lowest price is ${money(st.med!)}.` : ''}` : '',
      ].filter(Boolean) }]),
      { h2: 'Before you go', paras: RULES(c) },
    ],
    faq: [
      { q: `What day is Christmas ${y}?`, a: `${long(day)}. Christmas Eve is ${long(eve)}.` },
      { q: 'Which NYC attractions are closed on Christmas?', a: `On their own sites, ${list(closed.slice(0, 8).map((x) => x.name))}${closed.length > 8 ? ` and ${closed.length - 8} more` : ''} say they close on Christmas Day.` },
      ...(season.length ? [{ q: 'Which holiday sights are on at Christmas?', a: `${list(season.slice(0, 6).map((x) => x.name))} have 2026 dates that include Christmas Day, per their official sites. Check each for the day's hours.` }] : []),
      ...(!on ? [] : [{ q: 'Are there parties on Christmas?', a: `${onDay ? `Yes: ${plural(onDay, 'party', 'parties')} on our list for Christmas night, ` : 'None are listed for Christmas night yet; '}${plural(onEve, 'party', 'parties')} on Christmas Eve, and ${st.n} in all from ${short(eve)} to ${short(end)}. The full list is in the table on this page.` }]),
      ...(early.length ? [{ q: 'Do museums close early on Christmas Eve?', a: `${list(early.map((x) => x.name))} ${early.length === 1 ? 'says it closes' : 'say they close'} early that day, per ${early.length === 1 ? 'its' : 'their'} official site${early.length === 1 ? '' : 's'}. Others may too: check before you go.` }] : []),
      { q: 'How often is this updated?', a: 'Every day: nights are added as they go on sale, and attraction hours carry the date we read them.' },
    ],
    ...(on ? { table: 'nights:christmas', tableTitle: `Every party from ${short(eve)} to ${short(end)}` } : {}),
    method: `Computed on ${TODAY_LINE(c)} from the attraction hours read on each official site ("closed" or "except" with Christmas or Dec 25 in the stated hours or the official-page note; early closing on Christmas Eve; season dates that include Dec 25) and the published nights on the site for ${short(eve)} to ${short(end)}. Recomputed daily.`,
    related: [['Christmas bars', '/blog/christmas-bars-nyc-2026'], ['Christmas parties', '/parties/christmas'], ['Christmas Eve parties', '/parties/christmas-eve'], ['Things to do in December', '/blog/things-to-do-in-nyc-in-december'], ['NYC attractions', '/attractions']],
  };
}

// ---------- New Year's Day: what is open (Dec 7, 2026 weekly run) ----------
// New Year's Eve nights took ~27% of ChatGPT's landings and ~31% of ticket clicks in the 28 days to Dec 6, and the
// day after is the third holiday most NYC museums and zoos close. Same method as Christmas: "closed ... New Year's
// Day / Jan 1" (or "except ...") in the stated hours or the official-page note, never a "Jan 1-Mar 16" style range;
// early closings on New Year's Eve; holiday-season sights whose 2026 dates span Jan 1. The nights from New Year's
// Day to the Sunday after link to the party pages. Up all year, with at least 5 attractions that state a closing.
const NYD_SHUT = /(?:closed|except)[^;.]*(?:new year['’]?s day|jan(?:uary)? 1(?![\d-–]))/i;
const NYE_EARLY = /early clos[^;.]*(?:new year['’]?s eve|dec(?:ember)? 31)|new year['’]?s eve[^;.]*closes? early/i;
const newYearNext = (today: string) => { const y = Number(today.slice(0, 4)); return today.slice(5) === '01-01' ? today : `${y + 1}-01-01`; };
const newYearEnd = (day: string) => addDays(day, (7 - weekday(day)) % 7 || 7); // the Sunday after (a week on when Jan 1 is a Sunday)
async function newYearGuide(c: Ctx): Promise<Guide | null> {
  const day = newYearNext(c.today), y = Number(day.slice(0, 4)), eve = addDays(day, -1), end = newYearEnd(day);
  const ps = c.parties.filter((p) => p.night_date >= day && p.night_date <= end);
  const onEve = c.parties.filter((p) => p.night_date === eve).length;
  const on = ps.length >= 10;
  const { attractions } = await import('./attractions');
  const att = attractions();
  const text = (x: typeof att[number]) => `${x.hours_recurring} ${x.notes}`;
  const closed = att.filter((x) => NYD_SHUT.test(text(x))).sort((p, q) => p.name.localeCompare(q.name));
  const early = att.filter((x) => NYE_EARLY.test(text(x))).sort((p, q) => p.name.localeCompare(q.name));
  const season = att.filter((x) => /seasonal 2026/i.test(x.notes)).map((x) => ({ x, r: seasonRange(x.hours_recurring) }))
    .filter((o): o is { x: typeof att[number]; r: [string, string] } => !!o.r && o.r[0] <= day && o.r[1] >= day && !NYD_SHUT.test(text(o.x)))
    .map((o) => o.x).sort((p, q) => p.name.localeCompare(q.name));
  const select = season.filter((x) => /dates only|select dates/i.test(x.hours_recurring));
  if (closed.length < 5) return null;
  const days: string[] = []; for (let d = day; d <= end; d = addDays(d, 1)) days.push(d);
  const nights = days.map((d) => [d, ps.filter((p) => p.night_date === d)] as const);
  const busiest = [...nights].sort((p, q) => q[1].length - p[1].length)[0];
  const onDay = nights[0][1].length;
  const st = nightStats(ps);
  const vs = venueStats(ps, c.venues);
  const aLink = (x: typeof att[number]) => a(x.path, x.name);
  return {
    slug: 'whats-open-on-new-years-day-nyc', status: 'published', published: '2026-12-07', updated: '2026-12-07',
    title: on ? `What's Open on New Year's Day in NYC ${y}: Sights and Nights` : `What's Open on New Year's Day in NYC ${y}: What Closes`,
    h1: on ? `What's open on New Year's Day in NYC ${y}: what closes, what stays in season, and the nights after midnight` : `What's open on New Year's Day in NYC ${y}: the attractions that close on the day`, short: "Open on New Year's Day", keyword: "what's open on new year's day in nyc",
    description: fit(on ? `What's open on New Year's Day in NYC ${y}: ${closed.length} attractions that say they close on Jan 1, ${season.length} holiday sights still in season, and ${st.n} parties that weekend.`
      : `What's open on New Year's Day in NYC ${y}: ${closed.length} attractions that say on their own sites that they close on ${long(day)}.`),
    answer: [`New Year's Day is ${long(day)}, ${y}.`,
      `${closed.length} attractions say on their own sites that they close that day, among them ${list(closed.slice(0, 4).map((x) => x.name))}.`,
      season.length ? `${season.length === 1 ? '1 holiday-season attraction has' : `${season.length} holiday-season attractions have`} 2026 dates that include Jan 1, such as ${list(season.slice(0, 3).map((x) => x.name))}; check each for the day's hours.` : '',
      on ? `From New Year's Day to ${WEEKDAY[weekday(end)]} we list ${st.n} parties: ${list(nights.filter(([, n]) => n.length).map(([d, n]) => `${n.length} on ${WEEKDAY[weekday(d)]}`))}.` : `The parties on New Year's Day and the weekend after are listed here as they go on sale.`].filter(Boolean).join(' '),
    intro: [
      on ? "New Year's Day is, with Thanksgiving and Christmas, one of the days many New York museums and zoos close. This page answers what is open from what each place says on its own site, and lists the nights out from New Year's Day to the weekend after."
        : "New Year's Day is, with Thanksgiving and Christmas, one of the days many New York museums and zoos close. This page answers what closes from what each place says on its own site; the nights out are added as they go on sale.",
      `The parties come from the ticket pages we read; the attraction hours from each place's official site, with the date we read them on its page.`,
    ].join('\n\n'),
    ...(on ? { nights: bookable(ps, 6), nightsTitle: "Nights out on New Year's Day weekend", venues: vs.slice(0, 6).map((x) => x.v.id) } : {}),
    sections: [
      { h2: "What closes on New Year's Day", paras: [
        `These attractions say on their own sites that they close on New Year's Day: ${closed.map(aLink).join('; ')}.`,
        `${early.length ? `${list(early.map((x) => x.name))} ${early.length === 1 ? 'says it closes' : 'say they close'} early on New Year's Eve. ` : ''}A place that is not on this list may still close or change its hours for the holiday: check its official site before you go.`,
      ] },
      ...(season.length ? [{ h2: "Holiday sights in season on New Year's Day", paras: [
        `These holiday-season attractions have 2026 dates that include Jan 1, read on their official sites: ${list(season.map(aLink))}.${select.length ? ` ${list(select.map((x) => x.name))} ${select.length === 1 ? 'runs' : 'run'} on select dates only.` : ''} Their dates span the holiday, but a season can still skip the day itself: check each page for the day's hours.`,
        `See ${a('/attractions', 'all NYC attractions')} for the rest.`,
      ] }] : []),
      ...(!on ? [] : [{ h2: "The nights on New Year's Day weekend", paras: [
        nights.map(([d, n]) => `${dateLink(c, d, long(d))}: ${n.length ? plural(n.length, 'party', 'parties') : 'no parties listed yet'}${d === day ? ` (${listLink(c, 'new-years-day', "New Year's Day parties")})` : ''}.`).join(' '),
        `${busiest[1].length ? `The busiest night so far is ${long(busiest[0])}, with ${busiest[1].length}.` : ''} ${vs.length ? `The venues with the most nights are ${list(vs.slice(0, 4).map((x) => `${venueLink(x.v)} (${x.nights.length})`))}.` : ''} ${onEve ? `The night before, New Year's Eve, has ${plural(onEve, 'party', 'parties')} on ${listLink(c, 'new-years-eve', "New Year's Eve parties")}.` : ''}`.trim(),
        st.genres.length ? `The sounds with the most nights: ${list(st.genres.slice(0, 5).map(([g, n]) => `${listLink(c, g, genreName(g).toLowerCase())} (${n})`))}.${st.prices.length ? ` Tickets start at ${money(st.low!)}; the typical lowest price is ${money(st.med!)}.` : ''}` : '',
      ].filter(Boolean) }]),
      { h2: 'Before you go', paras: RULES(c) },
    ],
    faq: [
      { q: `What day is New Year's Day ${y}?`, a: `${long(day)}, ${y}. New Year's Eve is ${long(eve)}.` },
      { q: "Which NYC attractions are closed on New Year's Day?", a: `On their own sites, ${list(closed.slice(0, 8).map((x) => x.name))}${closed.length > 8 ? ` and ${closed.length - 8} more` : ''} say they close on New Year's Day.` },
      ...(season.length ? [{ q: "Which holiday sights are on at New Year's?", a: `${list(season.slice(0, 6).map((x) => x.name))} have 2026 dates that include Jan 1, per their official sites. Check each for the day's hours.` }] : []),
      ...(!on ? [] : [{ q: "Are there parties on New Year's Day?", a: `${onDay ? `Yes: ${plural(onDay, 'party', 'parties')} on our list for New Year's Day, ` : "None are listed for New Year's Day yet; "}and ${st.n} in all from ${short(day)} to ${short(end)}. The full list is in the table on this page.` }]),
      ...(early.length ? [{ q: "Does anything close early on New Year's Eve?", a: `${list(early.map((x) => x.name))} ${early.length === 1 ? 'says it closes' : 'say they close'} early that day, per ${early.length === 1 ? 'its' : 'their'} official site${early.length === 1 ? '' : 's'}. Others may too: check before you go.` }] : []),
      { q: 'How often is this updated?', a: 'Every day: nights are added as they go on sale, and attraction hours carry the date we read them.' },
    ],
    ...(on ? { table: 'nights:newyear', tableTitle: `Every party from ${short(day)} to ${short(end)}` } : {}),
    method: `Computed on ${TODAY_LINE(c)} from the attraction hours read on each official site ("closed" or "except" with New Year's Day or Jan 1 in the stated hours or the official-page note, not a date range starting Jan 1; early closing on New Year's Eve; season dates that include Jan 1) and the published nights on the site for ${short(day)} to ${short(end)}. Recomputed daily.`,
    related: [["New Year's Day parties", '/parties/new-years-day'], ["New Year's Eve parties", '/parties/new-years-eve'], ["New Year's Eve in NYC", '/blog/new-years-eve-nyc-2026'], ["What's open on Christmas", '/blog/whats-open-on-christmas-nyc'], ['NYC attractions', '/attractions']],
  };
}

// ---------- MLK weekend (Dec 21, 2026, owner request) ----------
// ChatGPT sends a third of its landings to the New Year's Eve pages, and that wave ends on Jan 1. The next long
// weekend people plan for is MLK: on Dec 21, 33 nights were already on sale for Fri Jan 15 to Sun Jan 17, 2027. The
// party list (/parties/mlk-weekend) counts Saturday and Sunday only; this guide is the plan for the whole long
// weekend (Friday night to the Monday holiday): the nights, the Monday happy hours and what states it closes on the
// day. Up all year (a published slug never leaves the site): it is about the next MLK Day, nights shown from 10 on.
const MLK_SHUT = /closed[^;.]*(?:mlk|martin luther king)/i;
/** the MLK Day this page is about: this year's until it is over, then next year's */
const mlkNext = (today: string) => { const y = Number(today.slice(0, 4)), d = mlkDay(y); return today > d ? mlkDay(y + 1) : d; };
const mlkNights = (c: Ctx) => { const d = mlkNext(c.today); return c.parties.filter((p) => p.night_date >= addDays(d, -3) && p.night_date <= d); };
async function mlkGuide(c: Ctx): Promise<Guide | null> {
  const day = mlkNext(c.today), y = day.slice(0, 4), fri = addDays(day, -3);
  const ps = mlkNights(c);
  const on = ps.length >= 10;
  const { attractions } = await import('./attractions');
  const att = attractions();
  const closed = att.filter((x) => MLK_SHUT.test(`${x.hours_recurring} ${x.notes}`)).sort((p, q) => p.name.localeCompare(q.name));
  const rinks = att.map((x) => ({ x, r: seasonRange(x.hours_recurring) })).filter((o): o is { x: typeof att[number]; r: [string, string] } => !!o.r && /\brink\b/i.test(o.x.name) && o.r[0] <= fri && o.r[1] >= day)
    .sort((p, q) => p.x.name.localeCompare(q.x.name));
  const days = [fri, addDays(fri, 1), addDays(fri, 2), day];
  const nights = days.map((d) => [d, ps.filter((p) => p.night_date === d)] as const);
  const withN = nights.filter(([, n]) => n.length);
  const busiest = [...nights].sort((p, q) => q[1].length - p[1].length)[0];
  const st = nightStats(ps);
  const vs = venueStats(ps, c.venues);
  const monHH = c.bars.filter((b) => b.dealKnown && !b.doubt && b.windows.some((w) => w.days.includes('mon')));
  const aLink = (x: typeof att[number]) => a(x.path, x.name);
  const range = `${short(fri)} to ${short(day)}`;
  const nightsLine = list(withN.map(([d, n]) => `${n.length} on ${WEEKDAY[weekday(d)]}`));
  return {
    slug: 'mlk-weekend-nyc', status: 'published', published: '2026-12-21', updated: '2026-12-21',
    title: on ? `MLK Weekend in NYC ${y}: ${st.n} Parties, ${nightDate(fri, { month: 'short', day: 'numeric' })} to ${nightDate(day, { month: 'short', day: 'numeric' })}` : `MLK Weekend in NYC ${y}: Dates and Parties`,
    h1: `MLK weekend in NYC ${y}: the nights out from Friday to the Monday holiday`, short: 'MLK weekend in NYC', keyword: 'mlk weekend nyc',
    description: fit(on ? `MLK weekend in NYC ${y} (${range}): ${st.n} parties on sale so far, ${nightsLine}, plus Monday happy hours and what closes on the day. Updated daily.`
      : `MLK weekend in NYC ${y}: Martin Luther King Jr. Day is ${long(day)}. The parties from ${range} are added here as they go on sale.`),
    answer: [`Martin Luther King Jr. Day ${y} is ${long(day)}, so the long weekend runs from ${long(fri)} to the Monday holiday.`,
      on ? `We list ${plural(st.n, 'party', 'parties')} for it so far: ${nightsLine}.` : 'Its parties are added here as they go on sale.',
      on && busiest[1].length ? `The busiest night is ${long(busiest[0])}${vs.length ? `, and the venues with the most nights are ${list(vs.slice(0, 3).map((x) => x.v.name))}` : ''}.` : '',
      on && st.prices.length ? `Tickets start at ${money(st.low!)}, with fees.` : ''].filter(Boolean).join(' '),
    intro: [
      `MLK weekend is the first long weekend of the year: three nights out with the Monday off. This page follows what is actually on sale, from the ticket pages we read, so it fills in as promoters announce their nights.`,
      `Attraction hours come from each place's official site, with the date we read them on its page.`,
    ].join('\n\n'),
    ...(on ? { nights: bookable(ps, 8), nightsTitle: 'MLK weekend nights to book', venues: vs.slice(0, 6).map((x) => x.v.id) } : {}),
    sections: [
      { h2: 'Night by night', paras: [
        nights.map(([d, n]) => `${dateLink(c, d, long(d))}: ${n.length ? plural(n.length, 'party', 'parties') : 'no parties listed yet'}.`).join(' '),
        on ? `${vs.length ? `The venues with the most nights that weekend are ${list(vs.slice(0, 5).map((x) => `${venueLink(x.v)} (${x.nights.length})`))}. ` : ''}Saturday and Sunday are also on ${listLink(c, 'mlk-weekend', 'MLK weekend parties')}; date pages go live two weeks ahead.` : `Saturday and Sunday nights are listed on ${listLink(c, 'mlk-weekend', 'MLK weekend parties')} as they go on sale.`,
        on && st.genres.length ? `The sounds with the most nights: ${list(st.genres.slice(0, 5).map(([g, n]) => `${listLink(c, g, genreName(g).toLowerCase())} (${n})`))}.${st.prices.length ? ` Tickets start at ${money(st.low!)}; the typical lowest price is ${money(st.med!)}${st.free ? `, and ${plural(st.free, 'night is', 'nights are')} free` : ''}.` : ''}${st.start !== null ? ` The typical night starts around ${clock(st.start)}.` : ''}` : '',
      ].filter(Boolean) },
      { h2: 'The Monday off: happy hour and the day', paras: [
        `${plural(monHH.length, 'bar')} on our list publish a Monday happy hour, read on each bar's own site; they are on ${a('/happy-hours/monday', 'Monday happy hours')}. A holiday can change a bar's hours, so check its page before you go.`,
        [closed.length ? `${list(closed.map(aLink))} ${closed.length === 1 ? 'says' : 'say'} on ${closed.length === 1 ? 'its' : 'their'} official site${closed.length === 1 ? '' : 's'} that ${closed.length === 1 ? 'it closes' : 'they close'} on MLK Day.` : '',
          rinks.length ? `Skating is in season all weekend, per the rinks' own sites: ${rinks.map((o) => `${aLink(o.x)} (to ${short(o.r[1])})`).join('; ')}.` : '',
          `Most other places keep holiday hours of their own: see ${a('/attractions', 'NYC attractions')} and check each page.`].filter(Boolean).join(' '),
      ] },
      { h2: 'The rest of January', paras: [
        `For the whole month, see ${a('/blog/things-to-do-in-nyc-in-january', 'things to do in NYC in January')}; for the weekend ahead of any date, ${a('/blog/things-to-do-in-nyc-this-weekend', 'this weekend in NYC')}.`,
      ] },
      { h2: 'Before you go', paras: RULES(c) },
    ],
    faq: [
      { q: `When is MLK weekend ${y}?`, a: `Martin Luther King Jr. Day is ${long(day)}, ${y} (the third Monday of January), so the long weekend runs from ${long(fri)}.` },
      ...(on ? [{ q: 'How many parties are there on MLK weekend?', a: `${plural(st.n, 'party', 'parties')} on our list so far, from ${range}: ${nightsLine}. More are added as they go on sale.` }] : []),
      ...(on && busiest[1].length ? [{ q: 'Which night of MLK weekend is busiest?', a: `So far, ${long(busiest[0])}, with ${plural(busiest[1].length, 'party', 'parties')}.` }] : []),
      ...(closed.length ? [{ q: 'What is closed on MLK Day in NYC?', a: `Per ${closed.length === 1 ? 'its' : 'their'} own site${closed.length === 1 ? '' : 's'}, ${list(closed.map((x) => x.name))} ${closed.length === 1 ? 'closes' : 'close'} on MLK Day. Other places set their own holiday hours: check before you go.` }] : []),
      { q: 'How often is this updated?', a: 'Every day: nights are added as they go on sale, and nights that are over drop off.' },
    ],
    ...(on ? { table: 'nights:mlk', tableTitle: `Every party from ${range}` } : {}),
    method: `Computed on ${TODAY_LINE(c)} from the published nights on the site for ${range} (MLK Day as the third Monday of January, the weekend from the Friday before), the Monday happy hours read on each bar's own site, and the closings and season dates stated on each attraction's official site. Recomputed daily.`,
    related: [['MLK weekend parties', '/parties/mlk-weekend'], ['Things to do in January', '/blog/things-to-do-in-nyc-in-january'], ['Monday happy hours', '/happy-hours/monday'], ['Best clubs in NYC', '/blog/best-clubs-in-nyc'], ['NYC attractions', '/attractions']],
  };
}

// ---------- best happy hours ----------
const FRESH = () => Date.now() - 30 * 864e5;
function scoredBars(c: Ctx) {
  // the same holds as the cheapest-happy-hours guide: prices under $2 and two offers wait for a person to confirm them
  const REVIEW = new Set(['ben-jack-s-steakhouse-flatiron', 'mile-17-upper-east-side']);
  const ok = c.bars.filter((b) => b.dealKnown && !b.doubt && b.onMap && b.checked && Date.parse(b.checked) >= FRESH() && b.windows.length && !REVIEW.has(b.slug) && (b.cheapestDrink === null || b.cheapestDrink >= 2));
  return ok.map((b) => ({ b, s: (b.cheapestDrink !== null ? Math.max(0, 12 - b.cheapestDrink) * 10 : 0) + b.days.length * 6 + (b.hasFood ? 10 : 0) + (b.weekend ? 8 : 0) + (b.late ? 5 : 0) + Math.min(6, b.offers.length) * 3 }))
    .sort((x, y) => y.s - x.s || x.b.name.localeCompare(y.b.name));
}
function bestHappyHours(c: Ctx): Guide | null {
  const all = scoredBars(c);
  if (all.length < 10) return null;
  const seen = new Set<string>(), picks: Bar[] = [];
  // one per neighborhood, and one branch per chain
  for (const { b } of all) { if (seen.has(b.hoodSlug) || seen.has(b.name)) continue; seen.add(b.hoodSlug); seen.add(b.name); picks.push(b); if (picks.length >= 10) break; }
  const boroughs = [...new Set(picks.map((b) => b.borough).filter(Boolean))] as string[];
  const why = (b: Bar) => whyBar(b);
  return {
    slug: 'best-happy-hours-in-nyc', status: 'published', published: '2026-10-30', updated: '2026-11-02',
    title: 'The Best Happy Hours in NYC, Scored on Price and Hours', h1: 'The best happy hours in NYC, scored on price, hours and food', short: 'Best happy hours', keyword: 'best happy hours in nyc',
    description: fit(`The best happy hours in NYC: ${all.length} deals read on the bars' own sites in the last 30 days, scored on drink price, days, food and weekend hours.`),
    answer: `The best happy hours in NYC on our scores right now: ${list(picks.slice(0, 5).map((b) => `${b.name} in ${b.hood} (${drinkPrice(b) !== null ? `drinks from ${money(drinkPrice(b)!)}, ` : ''}${scheduleLabel(b).split(' · ')[0].replace(/^Daily/, 'daily')})`))}. We scored the ${all.length} happy hours whose deals we read on the bar's own site in the last 30 days, on drink price, days a week, food and weekend or late hours, one pick per neighborhood.`,
    intro: [
      'A good happy hour is cheap, runs often, and has something to eat. Those are things we can measure, so this list is scored rather than picked: every bar whose happy hour we read on its own site in the last 30 days gets points for a low drink price, for each day it runs, for food, and for a weekend or late-night window.',
      `To keep it useful across the city, the ten picks below are one per neighborhood (${list(boroughs)}). The cards show the live deal and hours; the table has the top 40 overall.`,
    ].join('\n\n'),
    picks: picks.map((b) => ({ slug: b.slug, why: why(b) })),
    sections: [
      { h2: 'How the score works', paras: [
        'Points come from the deal itself: up to 110 for a low drink price ($1 cheaper is 10 points), 6 for each day of the week it runs, 10 for food, 8 for a weekend window, 5 for a late-night window and 3 for each item on the deal (up to six). A bar whose deal we have not read in the last 30 days, or whose page showed different prices on our last re-check, is left out until it is read again.',
        `Nobody pays to be on this list: we do not sell placements. Where a bar's own site does not itemize the deal, it is not scored.`,
      ] },
      { h2: 'More ways to choose', paras: [
        `By price: ${a('/blog/cheapest-happy-hours-nyc', 'the cheapest happy hours by neighborhood')} and ${a('/happy-hours/cheap-drinks', 'drinks $6 and under')}. By food: ${a('/blog/cheap-happy-hour-food-nyc', 'cheap happy hour food')} and ${a('/blog/dollar-oysters-nyc', 'dollar oysters')}. By time: ${a('/blog/early-happy-hours-nyc', 'early happy hours')}, ${a('/blog/reverse-happy-hour-nyc', 'reverse happy hours')} and ${a('/blog/best-weekend-happy-hours-nyc', 'weekend happy hours')}. Or just ${a('/happy-hours/now', 'what is on right now')}.`,
        'Menu prices in NYC do not include the 8.875% sales tax, and the custom is to tip on the regular price. Some deals are served at the bar only.',
      ] },
    ],
    faq: [
      { q: 'What is the best happy hour in NYC?', a: `On our score, ${picks[0].name} in ${picks[0].hood}: ${dealLabel(picks[0])}, ${scheduleLabel(picks[0])}.` },
      { q: 'What time is happy hour in NYC?', a: 'Most often in the late afternoon into the early evening on weekdays; each bar sets its own hours, shown on its card. See what time is happy hour in NYC for the full breakdown.' },
      { q: 'How is this list made?', a: `From the deals bars publish on their own sites, read in the last 30 days: ${all.length} qualified, scored on price, days, food and weekend or late hours, one pick per neighborhood.` },
    ],
    table: 'top-hh', tableTitle: 'The top 40 happy hours in NYC',
    method: `Scored on ${TODAY_LINE(c)} from each bar's own published happy hour (read in the last 30 days), recomputed every time the site updates. Prices are menu prices before 8.875% tax and tip.`,
    related: [['NYC happy hours', '/happy-hours'], ['Happy hours right now', '/happy-hours/now'], ['Cheapest happy hours', '/blog/cheapest-happy-hours-nyc'], ['NYC nightlife guide', '/blog/nyc-nightlife-guide'], ['The happy hour map', '/map/happy-hours']],
  };
}

// ---------- St. Patrick's Day (Dec 3, 2026: built three months ahead so it is crawled before March) ----------
// Google ranks a new page slowly, and the season's searches start weeks before March 17. The page is computed from
// the bars' own published happy hours: the Irish pubs on our list (Irish in the bar's own cuisine or name) whose
// happy hour runs on the weekday St. Patrick's Day falls on, then the other pubs that day. Parties are added as they
// go on sale. The parade's details are not stated until its organizers post them.
const stPatsNext = (today: string) => { const y = Number(today.slice(0, 4)); return today > `${y}-03-17` ? `${y + 1}-03-17` : `${y}-03-17`; };
async function stPatricksGuide(c: Ctx): Promise<Guide | null> {
  const day = stPatsNext(c.today), y = Number(day.slice(0, 4)), dow = CODE[weekday(day)];
  const irish = (b: Bar) => /\birish\b/i.test(`${b.cuisine ?? ''} ${b.name}`);
  const onDay = (b: Bar) => !b.doubt && b.windows.some((w) => w.days.includes(dow));
  const pubs = c.bars.filter((b) => irish(b) && onDay(b)).sort((p, q) => (q.dealKnown ? 1 : 0) - (p.dealKnown ? 1 : 0) || p.name.localeCompare(q.name));
  if (pubs.length < 5) return null;
  const others = c.bars.filter((b) => b.category === 'pub' && !irish(b) && onDay(b) && b.dealKnown);
  const ps = c.parties.filter((p) => p.themes.includes('st-patricks') || (p.night_date >= addDays(day, -4) && p.night_date <= addDays(day, 4) && /patrick|paddy|shamrock|irish/i.test(p.title)));
  const hoods = [...pubs.reduce((m, b) => m.set(b.hood, (m.get(b.hood) ?? 0) + 1), new Map<string, number>())].sort((p, q) => q[1] - p[1]);
  const { attractions } = await import('./attractions');
  const cathedral = attractions().find((x) => x.id === 'st-patricks');
  const W = DAY_NAME[dow];
  return {
    slug: 'st-patricks-day-nyc', status: 'published', published: '2026-12-03', updated: '2026-12-03',
    title: `St. Patrick's Day NYC ${y}: Irish Pubs, Happy Hours, Parties`, h1: `St. Patrick's Day in NYC ${y}: Irish pubs with a happy hour that day, and the parties`, short: `St. Patrick's Day ${y}`, keyword: `st patricks day nyc ${y}`,
    description: fit(`St. Patrick's Day in NYC ${y} is a ${W}: ${pubs.length} Irish pubs with a happy hour that day, ${others.length} more pubs with a deal, and the parties as they go on sale.`),
    answer: [`St. Patrick's Day ${y} is ${long(day)}.`,
      `On our list, ${pubs.length} Irish pubs run a happy hour on ${W}s, among them ${list(pubs.slice(0, 4).map((b) => `${b.name} in ${b.hood}`))}, and ${others.length} other pubs have a ${W} deal.`,
      ps.length ? `${ps.length === 1 ? '1 party is' : `${ps.length} parties are`} on sale for that week so far.` : 'Parties for the week are added here as they go on sale.'].join(' '),
    intro: [
      `St. Patrick's Day falls on a ${W} in ${y}, so the happy hour a pub runs on ${W}s is the one that counts. This page starts from the deals each bar publishes on its own site: the Irish pubs on our list whose happy hour runs that weekday, then the other pubs with a ${W} deal.`,
      `Bars often change their hours and specials on March 17 itself, and the busiest pubs may skip happy hour that day: check the bar's own page before you go.`,
    ].join('\n\n'),
    picks: pubs.slice(0, 10).map((b) => ({ slug: b.slug, why: whyBar(b, dow) })),
    sections: [
      { h2: `Irish pubs with a happy hour on ${W}s`, paras: [
        `${pubs.map((b) => `${a(`/bars/${b.slug}`, b.name)} (${b.hood}, ${dayHours(b, dow)}${dealLabel(b) ? `: ${esc(noDash(dealLabel(b)!))}` : ''})`).join('; ')}.`,
        hoods.length > 1 ? `Most of them are in ${list(hoods.slice(0, 3).map(([h, n]) => `${h} (${n})`))}.` : '',
      ].filter(Boolean) },
      ...(others.length ? [{ h2: `More pubs with a ${W} happy hour`, paras: [
        `${list(others.slice(0, 12).map((b) => `${a(`/bars/${b.slug}`, b.name)} in ${esc(b.hood)}`))}${others.length > 12 ? `, and ${others.length - 12} more` : ''}. Each one's deal and hours are on its page, as published by the bar.`,
      ] }] : []),
      { h2: 'Parties around St. Patrick\'s Day', paras: [
        ps.length ? `${plural(ps.length, 'party', 'parties')} on sale so far: ${list(ps.slice(0, 6).map((p) => a(`/parties/${p.slug}`, cleanTitle(p.title))))}. All of them are on ${listLink(c, 'st-patricks-day', "St. Patrick's Day parties")}.`
          : `None are on sale yet. Party and bar-crawl tickets usually go on sale in the weeks before; they will be listed on ${listLink(c, 'st-patricks-day', "St. Patrick's Day parties")} and on this page.`,
      ] },
      { h2: 'The parade', paras: [
        `The NYC St. Patrick's Day Parade is run by its own organizers, who post the date, route and start time on the official site, nycstpatricksparade.org. As of Dec 3, 2026 the ${y} details were not posted yet, so we do not state them here.${cathedral ? ` ${a(cathedral.path, cathedral.name)}, the cathedral the day is named for, has its visiting hours on its page.` : ''}`,
      ] },
      { h2: 'Before you go', paras: RULES(c) },
    ],
    faq: [
      { q: `What day is St. Patrick's Day ${y}?`, a: `${long(day)}, ${y}.` },
      { q: `Which Irish pubs in NYC have a happy hour on St. Patrick's Day?`, a: `On our list, ${list(pubs.slice(0, 6).map((b) => `${b.name} (${dayHours(b, dow)})`))}${pubs.length > 6 ? ` and ${pubs.length - 6} more` : ''} run a happy hour on ${W}s, per their own sites. Bars can change their hours on March 17: check before you go.` },
      { q: `When is the NYC St. Patrick's Day Parade in ${y}?`, a: `The organizers post it on nycstpatricksparade.org; as of Dec 3, 2026 the ${y} date and route were not posted yet.` },
      { q: 'How often is this page updated?', a: 'Every day: the happy hours are re-read on the bars\' own sites, and parties are added as they go on sale.' },
    ],
    method: `Computed on ${TODAY_LINE(c)} from the happy hours bars publish on their own sites: pubs whose cuisine or name says Irish, with a happy hour on ${W}s, then other pubs with a ${W} deal. Parties are the published nights for the week of March 17 that name the day. Recomputed daily.`,
    related: [["St. Patrick's Day parties", '/parties/st-patricks-day'], ['Happy hours today', '/happy-hours/now'], ['Best happy hours in NYC', '/blog/best-happy-hours-in-nyc'], ['Cheap drinks', '/happy-hours/cheap-drinks']],
  };
}

// ---------- weeknights and neighborhoods: shared ----------
const CODE: Day[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']; // by getUTCDay
const noDash = (t: string) => t.replace(/\s*[–—]\s*/g, ' to ');
const runsOn = (b: Bar, d: Day) => b.windows.some((w) => w.days.includes(d));
const dayHours = (b: Bar, d: Day) => noDash(list(b.windows.filter((w) => w.days.includes(d)).map((w) => windowLabel(w).replace(/^open to /, 'until '))));
/** happy hours we can count: the deal was read on the bar's own site and the last re-check raised no doubt */
const liveHH = (c: Ctx) => c.bars.filter((b) => b.dealKnown && !b.doubt && b.windows.length);
/** the case for a scored bar, from its own published deal; with a day, that day's hours first */
function whyBar(b: Bar, d?: Day): string {
  const its = [...new Set(b.offers.filter((o) => tidy(o.item) && tidy(o.item).length <= 40).slice(0, 4).map((o) => `${o.price} ${tidy(o.item).toLowerCase()}`))];
  return [
    d ? `On ${DAY_NAME[d]}s the happy hour at ${b.name} runs ${dayHours(b, d)}; it is on ${b.days.length === 7 ? 'every day' : `${plural(b.days.length, 'day')} a week`} in all (${noDash(scheduleLabel(b))}).`
      : `${b.name} runs its happy hour ${b.days.length === 7 ? 'every day' : `${plural(b.days.length, 'day')} a week`} (${scheduleLabel(b)}).`,
    its.length ? `The deal: ${list(its)}.` : '',
    drinkPrice(b) !== null ? `Its cheapest drink is ${money(drinkPrice(b)!)}${drinkPrice(b)! <= 6 ? ', which puts it on our list of drinks $6 and under' : ''}.` : '',
    b.hasFood ? 'There is food on the happy-hour menu too.' : '',
    !d && b.weekend ? 'It also runs on the weekend.' : '', b.late ? 'There is a late-night window as well.' : '',
  ].filter(Boolean).join(' ');
}
/** the highest-scored bars that pass keep: one branch per chain, and one per neighborhood when perHood */
function pickBars(c: Ctx, keep: (b: Bar) => boolean, n: number, perHood: boolean): Bar[] {
  const seen = new Set<string>(), out: Bar[] = [];
  for (const { b } of scoredBars(c)) {
    if (!keep(b) || seen.has(b.name) || (perHood && seen.has(`h:${b.hoodSlug}`))) continue;
    seen.add(b.name); seen.add(`h:${b.hoodSlug}`); out.push(b);
    if (out.length >= n) break;
  }
  return out;
}
const triviaHood = (t: { v: string }) => triviaVenue(t.v)?.hood ?? null;

// ---------- "Things to do in NYC on a Monday night" ----------
const WEEKNIGHTS: Day[] = ['mon', 'tue', 'wed', 'thu', 'sun'];
function weeknightGuide(c: Ctx, d: Day): Guide | null {
  const D = DAY_NAME[d], dl = D.toLowerCase(), idx = CODE.indexOf(d);
  const hh = liveHH(c).filter((b) => runsOn(b, d));
  if (hh.length < 10) return null;
  const ps = within(c, 28).filter((p) => weekday(p.night_date) === idx);
  const first = addDays(c.today, (idx - weekday(c.today) + 7) % 7);
  const dates = [0, 7, 14, 21].map((n) => addDays(first, n));
  const st = nightStats(ps), vs = venueStats(ps, c.venues);
  const regular = vs.filter((x) => x.nights.length >= 2);
  const eve = hh.filter((b) => b.windows.some((w) => w.days.includes(d) && (hhMin(w.end) ?? 0) >= 19 * 60));
  const late = hh.filter((b) => b.windows.some((w) => w.days.includes(d) && (hhMin(w.start) ?? 0) >= 21 * 60));
  // drink prices only from deals read in the last 30 days (the scored list)
  const priced = scoredBars(c).filter(({ b }) => runsOn(b, d)).map(({ b }) => drinkPrice(b)).filter((x): x is number => x !== null);
  const tv = trivia.filter((t) => t.day === d);
  const tvBars = new Set(tv.map((t) => t.v)).size;
  const tvStarts = tv.map((t) => hhMin(t.start)).filter((x): x is number => x !== null);
  const tvHoods = [...tv.reduce((m, t) => { const h = triviaHood(t); return h ? m.set(h, (m.get(h) ?? 0) + 1) : m; }, new Map<string, number>())].sort((x, y) => y[1] - x[1]);
  const triviaLink = DAY_PAGES.includes(d) ? a(`/trivia/${daySlugOf(d)}`, `${D} trivia`) : a('/trivia', 'the trivia page');
  const picks = pickBars(c, (b) => runsOn(b, d), 6, true);
  const perDate = dates.map((x) => [x, ps.filter((p) => p.night_date === x).length] as const);
  const partyLine = ps.length
    ? [`We list ${plural(ps.length, `${D} party`, `${D} parties`)} in the next four weeks: ${list(perDate.filter(([, n]) => n).map(([x, n]) => `${dateLink(c, x, short(x))} (${n})`))}${perDate.some(([, n]) => !n) ? `; the other ${D}s have none on our list yet` : ''}.`,
        st.start !== null ? (ps.length === 1 ? `It starts at ${clock(st.start)}.` : `They typically start around ${clock(st.start)}.`) : '',
        st.prices.length ? `Tickets start at ${money(st.low!)}, typically ${money(st.med!)} with fees${st.free ? `, and ${plural(st.free, 'night is', 'nights are')} free` : ''}.` : ''].filter(Boolean).join(' ')
    : `No ${D} parties are on our list for the next four weeks yet. Most NYC club nights are on Friday and Saturday; ${D} nights are added as promoters announce them, and this page updates every day.`;
  const others = WEEKNIGHTS.filter((x) => x !== d).map((x): [string, string] => [`${DAY_NAME[x]} night in NYC`, `/blog/things-to-do-in-nyc-on-a-${DAY_NAME[x].toLowerCase()}-night`]);
  const sections: Guide['sections'] = [
    { h2: `${D} night parties`, paras: [
      partyLine,
      ...(ps.length ? [`Coming up: ${list(vs.slice(0, 5).map((x) => `${partyLink(x.nights[0])} at ${venueLink(x.v)} on ${short(x.nights[0].night_date)}`))}.${st.genres.length ? ` The most played sounds on ${D}s: ${list(st.genres.slice(0, 3).map(([g]) => listLink(c, g, genreName(g).toLowerCase())))}.` : ''}`] : []),
      ...(regular.length ? [`${cap(list(regular.slice(0, 4).map((x) => `${venueLink(x.v)} (${x.nights.length} ${D}s)`)))} ${regular.length === 1 ? 'has' : 'have'} more than one ${D} on the calendar, the closest thing to a regular ${D} night. Every one is on ${listLink(c, dl, `${D} parties`)}.`] : []),
    ] },
    { h2: `Happy hour on a ${D}`, paras: [
      `${plural(hh.length, 'bar')} on our list run a happy hour on ${D}s, and ${eve.length} of them go until 7pm or later, so there is time after work.${priced.length ? ` The cheapest drink among the deals we read in the last 30 days is ${money(Math.min(...priced))}; the typical cheapest is ${money(median(priced)!)}.` : ''}`,
      `The picks below are one per neighborhood, scored on drink price, days, food and hours; the table at the end has the top 40, and ${c.hh.has(dl) ? a(`/happy-hours/${dl}`, `every ${D} happy hour`) : 'every happy hour'} is on its own page with a map.`,
    ] },
    ...(tv.length ? [{ h2: `Trivia on ${D} nights`, paras: [
      `We track ${plural(tv.length, 'trivia night')} at ${plural(tvBars, 'bar')} on ${D}s${tvStarts.length ? `, the first starting at ${clock(Math.min(...tvStarts))}` : ''}.${tvHoods.length ? ` The most are in ${list(tvHoods.slice(0, 3).map(([h, n]) => `${esc(h)} (${n})`))}.` : ''} The times, hosts and prizes we could confirm are on ${triviaLink}, and some of these bars run a happy hour during the game.`,
    ] }] : []),
    ...(late.length ? [{ h2: `Late on a ${D}`, paras: [
      `${plural(late.length, 'bar')} on our list run a late happy hour on ${D}s, starting at 9pm or later: ${list(late.slice(0, 6).map((b) => `${a(`/bars/${b.slug}`, b.name)} in ${esc(b.hood)} (${dayHours(b, d)})`))}. ${a('/blog/reverse-happy-hour-nyc', 'Reverse happy hours')} has them all.`,
    ] }] : []),
    { h2: 'Before you go', paras: RULES(c) },
  ];
  return {
    slug: `things-to-do-in-nyc-on-a-${dl}-night`, status: 'published', published: '2026-11-02', updated: '2026-11-02',
    title: `Things to Do in NYC on a ${D} Night: Parties and Deals`, h1: `Things to do in NYC on a ${D} night: parties, happy hours and trivia`, short: `${D} night in NYC`, keyword: `things to do in nyc on a ${dl} night`,
    description: fit(`Things to do in NYC on a ${D} night: ${hh.length} happy hours, ${tv.length ? `${tv.length} trivia nights` : 'trivia'} and ${plural(ps.length, 'party', 'parties')} in the next four weeks, from data updated daily.`),
    answer: `On a ${D} night in NYC there are three ways to go out: happy hour, which ${plural(hh.length, 'bar')} on our list run on ${D}s (${eve.length} until 7pm or later)${priced.length ? `, with drinks from ${money(Math.min(...priced))}` : ''}; trivia, ${tv.length ? `with ${plural(tv.length, 'game')} at ${plural(tvBars, 'bar')}` : 'though we track none on that night yet'}; and parties, ${ps.length ? `${plural(ps.length, 'night')} in the next four weeks${vs.length ? ` at ${list(vs.slice(0, 3).map((x) => x.v.name))}` : ''}` : 'none listed for the next four weeks yet'}.`,
    intro: [
      `Most guides to going out in New York are about the weekend. A ${D} is quieter, with fewer club nights, but we track the happy hours, trivia nights and parties that run on one: the deals from the bars' own sites, the games from the bars and hosts, and the parties from the ticket pages. This page puts them together, and it is recomputed every day.`,
      `Below: the ${D} parties for the next four weeks, the happy hours to start with (one pick per neighborhood), trivia, and the late deals.`,
    ].join('\n\n'),
    nights: bookable(ps, 6), nightsTitle: `${D} nights to book`, venues: vs.slice(0, 6).map((x) => x.v.id),
    picks: picks.map((b) => ({ slug: b.slug, why: whyBar(b, d) })),
    sections,
    faq: [
      { q: `What is there to do in NYC on a ${D} night?`, a: `Happy hour at ${plural(hh.length, 'bar')} on our list, ${tv.length ? `${plural(tv.length, 'trivia night')}, ` : ''}and ${plural(ps.length, 'party', 'parties')} in the next four weeks. The picks and the table on this page have the details.` },
      { q: `Are there parties on ${D} nights in NYC?`, a: ps.length ? `Yes: ${plural(ps.length, `${D} party`, `${D} parties`)} on our list in the next four weeks${vs.length ? `, at ${plural(vs.length, 'venue')} including ${list(vs.slice(0, 3).map((x) => x.v.name))}` : ''}.` : `None on our list for the next four weeks yet; Friday and Saturday have the most nights. This page updates daily.` },
      { q: `Which bars have happy hour on ${D}?`, a: `${plural(hh.length, 'bar')} on our list.${picks.length ? ` The highest scored on ${D}: ${list(picks.slice(0, 3).map((b) => `${b.name} in ${b.hood} (${dayHours(b, d)})`))}.` : ''}` },
      ...(tv.length ? [{ q: `Is there trivia on ${D} nights in NYC?`, a: `Yes: ${plural(tv.length, 'trivia night')} at ${plural(tvBars, 'bar')} on our list${tvStarts.length ? `, the first at ${clock(Math.min(...tvStarts))}` : ''}.` }] : []),
      ...(late.length ? [{ q: `Where is there a late happy hour on a ${D}?`, a: `${list(late.slice(0, 3).map((b) => `${b.name} in ${b.hood} (${dayHours(b, d)})`))}${late.length > 3 ? `, and ${plural(late.length - 3, 'more bar')}` : ''}.` }] : []),
    ],
    table: `hh-day:${d}`, tableTitle: `The top ${D} happy hours`,
    method: `Computed on ${TODAY_LINE(c)} from the published ${D} nights on the site for the next four weeks, the happy hours bars publish on their own sites (the picks, prices and table use deals read in the last 30 days), and the trivia nights we track. Recomputed every day.`,
    related: [[`${D} happy hours`, `/happy-hours/${dl}`], [`${D} trivia`, `/trivia/${dl}`], [`${D} parties`, `/parties/${dl}`], ['Parties tonight', '/parties/tonight'], ...others.slice(0, 3), ['NYC nightlife guide', '/blog/nyc-nightlife-guide']],
  };
}

// ---------- "<Neighborhood> nightlife" ----------
const ORD = ['', '', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const hoodNights = (c: Ctx, h: string) => within(c, 60).filter((p) => slugify(area(venueOf(p, c.venues), p)) === h);
/** every neighborhood with party nights in the next 60 days, most first: [slug, name, nights] */
function hoodRanks(c: Ctx): [string, string, number][] {
  const m = new Map<string, [string, number]>();
  const skip = new Set(['nyc', ...Object.values(BOROUGH_SLUG), 'the-bronx']);
  for (const p of within(c, 60)) { const n = area(venueOf(p, c.venues), p), s = slugify(n); if (!skip.has(s)) m.set(s, [n, (m.get(s)?.[1] ?? 0) + 1]); }
  return [...m].map(([s, [n, k]]): [string, string, number] => [s, n, k]).sort((x, y) => y[2] - x[2]);
}
/** the neighborhoods with enough of both halves of a night out: 12+ party nights at 3+ venues, and 8+ bars we track */
function nightlifeHoods(c: Ctx): [string, string][] {
  return hoodRanks(c).filter(([s, , n]) => n >= 12 && new Set(hoodNights(c, s).map((p) => p.venue_id)).size >= 3 && c.bars.filter((b) => slugify(b.hood) === s).length >= 8)
    .slice(0, 8).map(([s, n]) => [s, n]);
}
function hoodGuide(c: Ctx, slug: string, name: string, blog: Set<string>, all: [string, string][]): Guide | null {
  const ps = hoodNights(c, slug);
  // running text says "the Lower East Side"; titles and the keyword keep the bare name
  const nm = /^(Lower|Upper|East|West|Financial|Meatpacking)\b/.test(name) ? `the ${name}` : name, Nm = cap(nm);
  const st = nightStats(ps), vs = venueStats(ps, c.venues);
  const inHood = (b: Bar) => slugify(b.hood) === slug;
  const bars = c.bars.filter(inHood);
  const hh = liveHH(c).filter(inHood);
  if (vs.length < 3 || hh.length < 3) return null;
  const fresh = scoredBars(c).map(({ b }) => b).filter(inHood);
  const priced = fresh.map(drinkPrice).filter((x): x is number => x !== null);
  const cheapest = fresh.filter((b) => drinkPrice(b) !== null).sort((x, y) => drinkPrice(x)! - drinkPrice(y)!)[0] ?? null;
  const starts = new Map<number, number>();
  for (const b of hh) for (const w of b.windows) { const m = hhMin(w.start); if (m !== null && m >= 12 * 60 && m <= 19 * 60) starts.set(m, (starts.get(m) ?? 0) + 1); }
  const hhStart = [...starts].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null;
  const wk = hh.filter((b) => b.weekend).length, late = hh.filter((b) => b.late).length;
  const tv = trivia.filter((t) => slugify(triviaHood(t) ?? '') === slug);
  const tvDays = [...new Set(DAYS.filter((d) => tv.some((t) => t.day === d)))];
  const days = busiest(st.byDay);
  const rank = hoodRanks(c).findIndex(([s]) => s === slug) + 1;
  const borough = vs[0].v.borough ?? bars[0]?.borough ?? null;
  const hhSlug = bars[0]?.hoodSlug ?? slug;
  const hhLink = c.hh.has(hhSlug) ? a(`/happy-hours/${hhSlug}`, `${name} happy hours`) : `the ${a('/happy-hours', 'happy hours page')}`;
  const crawl = blog.has(`${hhSlug}-bar-crawl`) ? ` The ${a(`/blog/${hhSlug}-bar-crawl`, `${name} bar crawl`)} links several of them on one walk.` : '';
  const top = vs.slice(0, 6);
  const neighbors = all.filter(([s]) => s !== slug);
  const picks = pickBars(c, inHood, 5, false);
  return {
    slug: `${slug}-nightlife`, status: 'published', published: '2026-11-02', updated: '2026-11-02',
    title: `${name} Nightlife: Clubs, Parties and Happy Hours`, h1: `${name} nightlife: the clubs, the nights and the happy hours, by the numbers`, short: `${name} nightlife`, keyword: `${name.toLowerCase()} nightlife`,
    description: fit(`${name} nightlife from our data: ${st.n} party nights at ${vs.length} venues in the next 60 days, ${hh.length} happy hours, start times and ticket prices, updated daily.`),
    answer: `${Nm} has ${plural(st.n, 'party night')} on our list for the next 60 days at ${plural(vs.length, 'venue')}, led by ${list(vs.slice(0, 3).map((x) => `${x.v.name} (${x.nights.length})`))}, and ${plural(hh.length, 'happy hour')} we track${priced.length ? `, with drinks from ${money(Math.min(...priced))}` : ''}. ${days[0][0]} is the busiest night${st.start !== null ? `, and parties typically start around ${clock(st.start)}` : ''}.`,
    intro: [
      `What going out in ${nm} looks like right now, from what is on sale and what the bars publish: the venues with the most nights, when they happen and what they cost, and the happy hours to start with. Every number on this page is computed from our own records, so it moves with the calendar.`,
      `Below: the venues one by one, when to go, happy hour${tv.length ? ', trivia' : ''} and the rules to know, then every ${name} venue in a table with its next night.`,
    ].join('\n\n'),
    nights: bookable(ps), nightsTitle: `Next nights in ${nm}`, venues: top.map((x) => x.v.id),
    picks: picks.map((b) => ({ slug: b.slug, why: whyBar(b) })),
    sections: [
      { h2: `The venues, by nights on the calendar`, paras: top.map((x, i) => x.nights.length === 1 ? `<strong>${i + 1}. ${venueLink(x.v)}</strong>: one night in the next 60 days, ${partyLink(x.next)} on ${short(x.next.night_date)}${x.next.event_status === 'sold_out' ? ' (sold out)' : `, ${price(x.next)}`}${x.genres.length ? `, with ${esc(sound(x))} on the bill` : ''}.` : `<strong>${i + 1}. ${venueLink(x.v)}</strong>: ${plural(x.nights.length, 'night')} in the next 60 days, ${x.genres.length ? `mostly ${esc(sound(x))}` : 'with no genre tagged by the seller'}. ${x.start !== null ? `Nights usually start around ${clock(x.start)}; ` : ''}${tix(x)}. Next up: ${partyLink(x.next)} on ${short(x.next.night_date)}${x.next.event_status === 'sold_out' ? ' (sold out)' : `, ${price(x.next)}`}.`) },
      { h2: 'When to go and what it costs', paras: [
        `${days[0][0]} is the busiest night with ${plural(days[0][1], 'party', 'parties')}, then ${days[1][0]} (${days[1][1]}) and ${days[2][0]} (${days[2][1]}).${st.start !== null ? ` The typical night starts around ${clock(st.start)}, and ${pct(st.late, st.starts)}% start at 10pm or later.` : ''}`,
        st.prices.length ? `Tickets start at ${money(st.low!)} and the typical lowest price is ${money(st.med!)}, with fees; ${pct(st.under30, st.prices.length)}% of the priced nights cost $30 or less${st.free ? `, and ${plural(st.free, 'night is', 'nights are')} free` : ''}.` : 'The sellers have not published prices for these nights yet.',
        st.genres.length ? `The most booked sounds: ${list(st.genres.slice(0, 5).map(([g, n]) => `${listLink(c, g, genreName(g).toLowerCase())} (${n})`))}. Every ${name} night is on ${listLink(c, slug, `${name} parties`)}.` : '',
      ].filter(Boolean) },
      { h2: `Happy hour in ${nm}`, paras: [
        `${plural(hh.length, 'bar')} in ${nm} on our list publish a happy hour${hhStart !== null ? `, most often starting at ${clock(hhStart)}` : ''}.${cheapest ? ` Among the deals we read in the last 30 days, the cheapest drink is ${money(drinkPrice(cheapest)!)} at ${a(`/bars/${cheapest.slug}`, cheapest.name)}${priced.length >= 3 ? `, and the typical cheapest is ${money(median(priced)!)}` : ''}.` : ''}${wk ? ` ${plural(wk, 'bar runs', 'bars run')} one on the weekend${late ? ` and ${plural(late, 'has', 'have')} a late-night window` : ''}.` : late ? ` ${plural(late, 'bar has', 'bars have')} a late-night window.` : ''}`,
        `The picks below are the highest scored in ${nm}; every deal is on ${hhLink}.${crawl}`,
      ] },
      ...(tv.length ? [{ h2: `Trivia in ${nm}`, paras: [
        `We track ${plural(tv.length, 'trivia night')} at ${plural(new Set(tv.map((t) => t.v)).size, 'bar')} in ${nm}, on ${list(tvDays.map((d) => `${DAY_NAME[d]}s`))}. Times and hosts are on ${a('/trivia', 'the trivia page')}.`,
      ] }] : []),
      { h2: 'Around the neighborhood', paras: [
        [borough === 'Brooklyn' ? `For the rest of the borough, see ${a('/blog/best-clubs-in-brooklyn', 'the best clubs in Brooklyn')}.` : borough === 'Manhattan' ? `For the rest of the borough, see ${a('/blog/best-clubs-in-manhattan', 'the best clubs in Manhattan')}.` : '',
          neighbors.length ? `Other neighborhood guides: ${list(neighbors.map(([s, n]) => a(`/blog/${s}-nightlife`, `${n} nightlife`)))}.` : '',
          `For the whole city, ${a('/blog/nyc-nightlife-guide', 'the NYC nightlife guide')}.`].filter(Boolean).join(' '),
      ] },
      { h2: 'Before you go', paras: RULES(c) },
    ],
    faq: [
      { q: `Is ${nm} good for nightlife?`, a: `By the numbers, yes: ${plural(st.n, 'party night')} at ${plural(vs.length, 'venue')} on our list for the next 60 days${rank === 1 ? ', the most of any NYC neighborhood' : rank > 1 && rank < ORD.length ? `, the ${ORD[rank]} most of any NYC neighborhood` : ''}, and ${plural(hh.length, 'happy hour')}.` },
      { q: `What are the best clubs in ${nm}?`, a: `By nights on the calendar: ${list(vs.slice(0, 3).map((x) => `${x.v.name} (${plural(x.nights.length, 'night')})`))} in the next 60 days.` },
      { q: `What night is busiest in ${nm}?`, a: `${days[0][0]}, with ${days[0][1]} of the ${st.n} nights, then ${days[1][0]} (${days[1][1]}).` },
      ...(st.start !== null ? [{ q: `What time do parties start in ${nm}?`, a: `Typically around ${clock(st.start)}; ${pct(st.late, st.starts)}% start at 10pm or later. Bars and clubs can serve until 4am.` }] : []),
      ...(cheapest ? [{ q: `Where is the cheapest happy hour in ${nm}?`, a: `Among the deals we read in the last 30 days, ${cheapest.name}, with drinks from ${money(drinkPrice(cheapest)!)} (${noDash(scheduleLabel(cheapest))}).` }] : []),
    ],
    table: `hood:${slug}`, tableTitle: `Every ${name} venue, ranked`,
    method: `Computed on ${TODAY_LINE(c)} from the ${st.n} published party nights in ${nm} for the next 60 days and the ${hh.length} happy hours we track there (each read from the bar's own site; prices from deals read in the last 30 days), recomputed every day.`,
    related: [[`${name} parties`, `/parties/${slug}`], [`${name} happy hours`, `/happy-hours/${hhSlug}`], [`${name} bar crawl`, `/blog/${hhSlug}-bar-crawl`], ['Best neighborhoods for nightlife', '/blog/best-neighborhoods-for-nightlife-nyc'], ['NYC nightlife guide', '/blog/nyc-nightlife-guide'], ['Parties tonight', '/parties/tonight']],
  };
}

/**
 * The internal pages this build publishes that the guides link to. A link to anything else (a post that
 * did not build today, a list below its minimum) becomes plain text, so a guide never breaks the build.
 */
async function knownPaths(c: Ctx, own: Guide[]): Promise<Set<string>> {
  const { GUIDES } = await import('./guides');
  const { blogPosts } = await import('./data');
  const { autoGuides } = await import('./autoGuides');
  const { venuePages } = await partyData();
  // Nov 26: attraction and trivia pages were missing here, so the "what's open" guides named 26 attractions and
  // linked none of them (the attraction pages had 2 internal links each)
  const { attractions, attractionCategories } = await import('./attractions');
  const { DAY_PAGES, BOROUGH_PAGES, daySlugOf } = await import('./activities');
  return new Set([
    '/', '/blog', '/parties', '/parties/genres', '/parties/calendar', '/happy-hours', '/happy-hours/now', '/happy-hours/neighborhoods', '/trivia', '/map', '/map/happy-hours', '/map/parties', '/contact',
    '/attractions', '/nyc-happy-hour-index', '/nyc-nye-price-index', '/press', '/about', '/editorial-policy',
    ...attractions().map((x) => x.path), ...attractionCategories().map((x) => `/attractions/${x.slug}`),
    ...DAY_PAGES.map((d) => `/trivia/${daySlugOf(d)}`), ...BOROUGH_PAGES.map(([slug]) => `/trivia/${slug}`),
    ...[...GUIDES, ...(await autoGuides()), ...own].map((g) => `/blog/${g.slug}`), ...(await blogPosts()).map((p) => `/blog/${p.slug}`),
    ...[...c.lists].map((x) => `/parties/${x}`), ...[...c.hh].map((x) => `/happy-hours/${x}`), ...[...c.dates].map((d) => `/parties/date/${d}`),
    ...c.parties.map((p) => `/parties/${p.slug}`), ...venuePages.map((v) => `/parties/venue/${v.id}`), ...c.bars.map((b) => `/bars/${b.slug}`),
  ]);
}
const unlink = (t: string, ok: Set<string>) => t.replace(/<a href="(\/[^"]*)">(.*?)<\/a>/g, (m, href: string, text: string) => (ok.has(href) ? m : text));

/** the newest read of a ticket page among the nights a guide shows: its cards, its links and its table (a venue there
 *  stands for its upcoming nights); undefined when it shows none */
async function listingsRead(c: Ctx, g: Guide): Promise<string | undefined> {
  const t = g.table ? await nightTable(g.table) : null;
  const text = [g.answer, g.intro ?? '', ...g.sections.flatMap((x) => x.paras)].join(' ');
  const hrefs = new Set([...(g.nights ?? []).map((s) => `/parties/${s}`), ...[...text.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), ...(t?.rows ?? []).flatMap((r) => r.map((x) => x.href ?? ''))]);
  return newestCheck(c.parties.filter((p) => hrefs.has(`/parties/${p.slug}`) || hrefs.has(`/parties/venue/${p.venue_id}`)).map((p) => p.last_checked)) ?? undefined;
}

let cache: Promise<Guide[]> | null = null;
export function nightGuides(): Promise<Guide[]> {
  cache ??= (async () => {
    const c = await ctx();
    const { GUIDES } = await import('./guides');
    const { blogPosts } = await import('./data');
    const { autoGuides } = await import('./autoGuides');
    const blog = new Set([...GUIDES, ...(await autoGuides())].map((g) => g.slug).concat((await blogPosts()).map((p) => p.slug)));
    const hoods = nightlifeHoods(c);
    const out = [
      ...CLUBS.map((s) => clubGuide(c, s)), nightlifeGuide(c), costGuide(c), youngGuide(c), weekendGuide(c), await decemberGuide(c), await januaryGuide(c), await februaryGuide(c), await mlkGuide(c), await thanksgivingGuide(c), await christmasGuide(c), await newYearGuide(c), await stPatricksGuide(c), bestHappyHours(c),
      ...WEEKNIGHTS.map((d) => weeknightGuide(c, d)), ...hoods.map(([s, n]) => hoodGuide(c, s, n, blog, hoods)),
    ].filter((g): g is Guide => !!g);
    const ok = await knownPaths(c, out);
    return Promise.all(out.map(async (g) => ({
      ...g, listings: await listingsRead(c, g), intro: g.intro && unlink(g.intro, ok),
      sections: g.sections.map((x) => ({ ...x, paras: x.paras.map((p) => unlink(p, ok)) })),
      related: g.related.filter(([, href]) => ok.has(href)),
    })));
  })();
  return cache;
}
