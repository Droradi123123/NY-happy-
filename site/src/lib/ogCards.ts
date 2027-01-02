/**
 * Which page gets which share image (Dec 5, 2026). The data pages, the holiday party hubs Google is asked to index,
 * the hubs and every published guide get a 1200x675 card of their own (lib/ogRender.mjs), rendered at build time
 * from the same numbers the page shows. A page with its own 1200px photo (a guide cover, an attraction, a party)
 * keeps the photo: a real photo is what Discover prefers. Served at /og/<key>.jpg (pages/og/[key].jpg.ts).
 */
import { nyePrices, usd } from './nyePrices';
import { priceIndex, money } from './priceIndex';
import { partyLists } from './partyLists';
import { allGuides, blogPaths } from './guides';
import { partyData, allBars, fmtDate } from './data';
import { newestCheck, checkedLabel } from './seo';
import { cardJpeg } from './ogRender.mjs';

export interface Card {
  kicker?: string; title: string; sub?: string; updated?: string;
  stat?: { value: string; label: string };
  chart?: { points: number[]; start: string; end: string; from: string; to: string };
}
export interface OgCard { path: string; key: string; card: Card }

const upd = (iso: string) => `Updated ${fmtDate(iso)}`;
const short = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const cardKey = (path: string) => (path === '/' ? 'home' : path.slice(1).replace(/\//g, '--'));

/** the cards never break a build: if one cannot be drawn here (a missing font file, a sharp without SVG support),
 *  every page keeps og-default.png and the build log says why */
let works: Promise<boolean> | null = null;
const cardsWork = () => (works ??= cardJpeg({ title: 'YaY NYC' }).then((b) => b.length > 1000, (e) => {
  console.warn(`og cards: off for this build (${e instanceof Error ? e.message : e}); pages share og-default.png`);
  return false;
}));

let cards: Promise<Map<string, OgCard>> | null = null;
export function ogCards(): Promise<Map<string, OgCard>> {
  cards ??= (async () => {
    const out = new Map<string, OgCard>();
    if (!(await cardsWork())) return out;
    const add = (path: string, card: Card) => out.set(path, { path, key: cardKey(path), card });
    // the newest check among the records behind each card, never the build date
    const pd = await partyData();
    const barRead = newestCheck((await allBars()).map((b) => b.checked)), partyRead = newestCheck(pd.parties.map((p) => p.last_checked));
    const seen = (d: string | null) => checkedLabel(d) || undefined;

    // the hubs (wording from each page's own h1 and intro; no numbers that could drift from the page)
    add('/', { kicker: 'New York City', title: 'Happy hours, parties and things to do in NYC', sub: "Deals and ticket prices read on each bar's and promoter's own page, with the date we checked.", updated: seen(newestCheck([barRead, partyRead])) });
    add('/happy-hours', { kicker: 'Happy hours', title: 'NYC Happy Hours', sub: "Drink prices and hours read on each bar's own site, with the date we checked.", updated: seen(barRead) });
    add('/happy-hours/neighborhoods', { kicker: 'Happy hours', title: 'NYC Happy Hours by Neighborhood', sub: 'Every neighborhood we track, with its cheapest happy hours.', updated: seen(barRead) });
    add('/happy-hours/now', { kicker: 'Happy hours', title: 'Happy Hour Right Now in NYC', sub: 'The happy hours on at this hour, across the five boroughs.', updated: seen(barRead) });
    add('/parties/calendar', { kicker: 'Parties', title: 'The NYC Party Calendar', sub: "Every night we list, day by day, with the ticket price from the promoter's own page.", updated: seen(partyRead) });
    add('/blog', { kicker: 'Guides', title: 'NYC Happy Hour and Party Guides', sub: 'Written from the prices and nights we check ourselves.' });
    add('/trivia', { kicker: 'Trivia and games', title: 'Trivia Nights in NYC', sub: 'Weekly bar trivia across the five boroughs, by night.' });

    if (pd.parties.length) add('/parties', { kicker: 'Parties', title: 'Parties in NYC', stat: { value: String(pd.parties.length), label: 'nights listed, each with its ticket link' }, updated: seen(partyRead) });

    // the NYE price index: the same nights followed every day, as a line
    const nye = await nyePrices();
    const year = nye.date.slice(0, 4);
    if (nye.trend) {
      const t = nye.trend;
      add('/nyc-nye-price-index', { kicker: `New Year's Eve ${year} · price index`, title: "NYC New Year's Eve party prices, tracked every day",
        chart: { points: t.series.map((s) => s.median), start: usd(t.start), end: usd(t.end), from: short(t.from), to: short(t.to) }, updated: upd(nye.built) });
    } else if (nye.median !== null) {
      add('/nyc-nye-price-index', { kicker: `New Year's Eve ${year} · price index`, title: "What New Year's Eve costs in NYC",
        stat: { value: usd(nye.median), label: `median cheapest ticket, ${nye.priced} nights` }, updated: upd(nye.built) });
    }

    // the happy hour price index
    const ix = await priceIndex();
    if (ix.city?.beer) add('/nyc-happy-hour-index', { kicker: 'Happy hour price index', title: 'NYC Happy Hour Prices, Neighborhood by Neighborhood',
      stat: { value: money(ix.city.beer.median), label: `median happy-hour beer, from ${ix.priced} bars' own menus` }, updated: upd(ix.built) });

    // the holiday party hubs and slices Google is asked to index
    for (const l of await partyLists()) {
      if (l.kind !== 'holiday' || !l.google || !l.parties.length) continue;
      add(`/parties/${l.slug}`, { kicker: l.parent ? `Parties · ${l.parent.short}` : 'Parties', title: l.h1,
        stat: { value: String(l.parties.length), label: l.parties.length === 1 ? 'night listed' : 'nights listed' }, updated: seen(newestCheck(l.parties.map((p) => p.last_checked))) });
    }

    // every published guide this build has
    const built = await blogPaths();
    for (const g of await allGuides()) {
      if (g.status !== 'published' || !built.has(`/blog/${g.slug}`)) continue;
      add(`/blog/${g.slug}`, { kicker: 'Guide', title: g.h1, updated: upd(g.updated) });
    }
    return out;
  })();
  return cards;
}
/** the card image for a page, or null */
export const ogCardFor = async (path: string) => { const c = (await ogCards()).get(path); return c ? `/og/${c.key}.jpg` : null; };
