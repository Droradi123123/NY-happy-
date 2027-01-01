/**
 * The NYC New Year's Eve Price Index (/nyc-nye-price-index): what a New Year's Eve party costs in NYC,
 * computed at build from the cheapest ticket listed for every NYE night we publish, plus the daily price
 * watch (party_price_snapshots, from Nov 9, 2026) and last season's holidays (site_holiday_history).
 * Every figure is a count, a median or a change of listed prices; nothing is estimated.
 */
import { partyData, priceSnapshots, holidayRecaps, nyeNights, venueOf, type Party } from './data';
import { partyTags } from './index';

const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const q = (xs: number[], f: number) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(f * (s.length - 1)))]; };
export const usd = (x: number | null) => (x === null ? 'n/a' : `$${Math.round(x)}`);

export interface Group { label: string; slug?: string; n: number; median: number | null; from: number | null }
export interface NyePrices {
  /** the last New Year's Eve is behind us and no new season is on sale: the figures are final (Dec 28) */
  over: boolean; venueCount: number;
  built: string; date: string; nights: Party[]; priced: number; free: number; soldOut: number;
  median: number | null; p25: number | null; p75: number | null; min: number | null; max: number | null;
  under50: number; under100: number; over200: number;
  boroughs: Group[]; kinds: Group[]; cheapest: Party[];
  /** the nights that still have a page: link only to these (a finished night leaves the site before `over` turns true) */
  liveSlugs: Set<string>;
  watch: { since: string | null; days: number; tracked: number; up: number; down: number; same: number; medianChangePct: number | null; riseMedianPct: number | null; newSoldOut: number };
  /** Dec 3: the same nights followed every day (a fixed group, so a night added later cannot move the median) */
  trend: { from: string; to: string; n: number; start: number; end: number; series: { day: string; median: number }[]; bigWeek: { from: string; to: string; change: number } | null; /** the first day the median was at its highest */ peak: { day: string; median: number } } | null;
  /** Jan 1, 2027: the last stretch, each night's price on December 15 against its last one (`halved`: fell by half or more) */
  late: { from: string; n: number; up: number; down: number; halved: number } | null;
  risers: { p: Party; from: number; to: number; since: string }[];
  halloween: { nights: number; median: number | null; soldOutPct: number | null } | null;
  hist: { from: number; to: number; n: number }[];
}

let cache: Promise<NyePrices> | null = null;
export function nyePrices(): Promise<NyePrices> {
  cache ??= (async () => {
    const { parties, venues } = await partyData();
    // Dec 28: a night that is over leaves site_parties, so on Jan 2 the index read "median $52 across 1 nights". The
    // season's nights now stay (view site_nye_nights), with the last price read before each one, and the figures are
    // final from 10 AM on New Year's Day until 20 nights of the next season are on sale.
    const live = parties.filter((p) => p.themes.includes('nye')), liveSlugs = new Set(live.map((p) => p.slug));
    const past = (await nyeNights()).filter((p) => p.event_status !== 'cancelled' && !liveSlugs.has(p.slug) && Date.parse(p.starts_at) < Date.now())
      .map((p) => ({ ...p, price_from: p.price_from === null ? null : Number(p.price_from) }));
    const seasonOf = (p: Party) => new Date(Date.parse(`${p.night_date}T12:00:00Z`) - 15 * 864e5).getUTCFullYear();
    const all = [...live, ...past], bySeason = (y: number) => all.filter((p) => seasonOf(p) === y);
    const seasons = [...new Set(all.map(seasonOf))].sort((a, b) => b - a);
    const season = seasons.find((y) => bySeason(y).length >= 20) ?? seasons[0] ?? new Date().getFullYear();
    const nights = bySeason(season);
    const over = new Date(Date.now() - 10 * 36e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) > `${season}-12-31`;
    const priceOf = (p: Party) => (p.price_status === 'free' ? 0 : p.price_from !== null && p.price_from > 0 ? p.price_from : null);
    // a $0 lowest offer next to paid tickets is an RSVP or deposit ticket type, not an entry price: left out (Nov 10)
    const priced = nights.filter((p) => p.price_status !== 'free' && p.price_from !== null && p.price_from > 0);
    const xs = priced.map((p) => p.price_from!);
    const group = (label: string, list: Party[], slug?: string): Group => {
      const ys = list.filter((p) => p.price_status !== 'free' && p.price_from !== null && p.price_from > 0).map((p) => p.price_from!);
      // a median needs at least 3 priced nights to mean anything
      return { label, slug, n: list.length, median: ys.length >= 3 ? median(ys) : null, from: ys.length ? Math.min(...ys) : null };
    };
    const boroughs = ['Manhattan', 'Brooklyn', 'Queens', 'The Bronx', 'Staten Island']
      .map((b) => group(b, nights.filter((p) => p.borough === b), `new-years-eve/${b.toLowerCase()}`)).filter((g) => g.n >= 3);
    const tagged = (t: string) => nights.filter((p) => partyTags(p, venueOf(p, venues)).includes(t));
    const kinds = [group('Open bar', tagged('openbar'), 'new-years-eve/open-bar'), group('Rooftop', tagged('rooftop'), 'new-years-eve/rooftop'), group('Boat and yacht', tagged('boat'), 'new-years-eve/boat'),
      group('Clubs and everything else', nights.filter((p) => !partyTags(p, venueOf(p, venues)).some((t) => ['openbar', 'rooftop', 'boat'].includes(t))))].filter((g) => g.n >= 3);
    // Jan 1, 2027: between the end of a night and 10 AM its page is gone while the index still read "right now": 16 broken
    // links stopped every build that morning. Only a night with a page can be bought or linked.
    const cheapest = [...priced].filter((p) => liveSlugs.has(p.slug) && p.event_status !== 'sold_out').sort((a, b) => a.price_from! - b.price_from!).slice(0, 8);

    // the price watch: each night's first snapshot against its latest one
    // matched on the slug: the parties the site reads (site_parties) carry no event id, so a match on the id found
    // nothing and the price watch never showed (fixed Dec 3); every snapshot is keyed to its night's slug below
    const slugs = new Set(nights.map((p) => p.slug));
    const snaps = (await priceSnapshots()).filter((s) => s.slug && slugs.has(s.slug) && s.day <= `${season}-12-31`).map((s) => ({ ...s, event_id: s.slug! }));
    const days = [...new Set(snaps.map((s) => s.day))].sort();
    const byEvent = new Map<string, typeof snaps>();
    for (const s of snaps) byEvent.set(s.event_id, [...(byEvent.get(s.event_id) ?? []), s]);
    let up = 0, down = 0, same = 0, newSoldOut = 0; const changes: number[] = [];
    for (const list of byEvent.values()) {
      const a = list[0], b = list[list.length - 1];
      if (a.day === b.day) continue;
      if (a.event_status !== 'sold_out' && b.event_status === 'sold_out') newSoldOut++;
      // a later $0 is a listing that stopped showing a price (RSVP or deposit tickets), not a night that got cheaper:
      // on Dec 16 twenty nights did that and the page counted them as price cuts (fixed Dec 26)
      if (a.price_from === null || b.price_from === null || a.price_from <= 0 || b.price_from <= 0) continue;
      if (b.price_from > a.price_from + 0.5) up++; else if (b.price_from < a.price_from - 0.5) down++; else same++;
      changes.push(((b.price_from - a.price_from) / a.price_from) * 100);
    }
    // the fixed group: nights with a listed price on the first day the watch covered most nights, and today
    const pricedOn = (d: string) => new Set(snaps.filter((s) => s.day === d && s.price_from !== null && s.price_from > 0).map((s) => s.event_id));
    const counts = days.map((d) => pricedOn(d).size), most = Math.max(0, ...counts);
    const d0 = days.find((d, i) => counts[i] >= 0.6 * most), dz = days[days.length - 1];
    let trend: NyePrices['trend'] = null;
    if (d0 && dz && d0 < dz) {
      const group = [...pricedOn(d0)].filter((id) => pricedOn(dz).has(id));
      const g = new Set(group);
      const series = days.filter((d) => d >= d0).map((d) => {
        const ys = snaps.filter((s) => s.day === d && g.has(s.event_id) && s.price_from !== null && s.price_from > 0).map((s) => s.price_from!);
        return ys.length >= 0.9 * group.length ? { day: d, median: median(ys)! } : null;
      }).filter((x): x is { day: string; median: number } => !!x);
      if (group.length >= 20 && series.length >= 7) {
        let bigWeek: { from: string; to: string; change: number } | null = null;
        for (let i = 7; i < series.length; i++) { const c = series[i].median - series[i - 7].median; if (!bigWeek || c > bigWeek.change) bigWeek = { from: series[i - 7].day, to: series[i].day, change: c }; }
        trend = { from: series[0].day, to: series[series.length - 1].day, n: group.length, start: series[0].median, end: series[series.length - 1].median, series, bigWeek: bigWeek && bigWeek.change > 0 ? bigWeek : null,
          peak: series.reduce((a, b) => (b.median > a.median ? b : a)) };
      }
    }
    const mid = `${season}-12-15`;
    let late: NyePrices['late'] = null;
    if (over && dz && dz > mid) {
      const at = (d: string) => new Map(snaps.filter((s) => s.day === d && s.price_from !== null && s.price_from > 0).map((s) => [s.event_id, s.price_from!]));
      const a = at(mid), b = at(dz), pairs = [...a].filter(([id]) => b.has(id)).map(([id, x]) => [x, b.get(id)!]);
      if (pairs.length >= 20) late = { from: mid, n: pairs.length, up: pairs.filter(([x, y]) => y > x + 0.5).length, down: pairs.filter(([x, y]) => y < x - 0.5).length, halved: pairs.filter(([x, y]) => y <= x / 2).length };
    }
    // the biggest increases of the cheapest listed ticket, first snapshot against the latest
    const byId = new Map(nights.map((p) => [p.slug, p]));
    const risers = [...byEvent.entries()].map(([id, list]) => {
      const ok = list.filter((s) => s.price_from !== null && s.price_from > 0);
      const a = ok[0], b = ok[ok.length - 1], p = byId.get(id);
      return a && b && p && b.day > a.day && b.price_from! > a.price_from! + 0.5 && p.event_status !== 'sold_out' ? { p, from: a.price_from!, to: b.price_from!, since: a.day } : null;
    }).filter((x): x is { p: Party; from: number; to: number; since: string } => !!x).sort((x, y) => (y.to - y.from) - (x.to - x.from)).slice(0, 10);
    const h = (await holidayRecaps()).find((x) => x.theme === 'halloween' && x.season === season);
    const edges = [0, 25, 50, 75, 100, 150, 200, Infinity];
    return {
      over, venueCount: new Set(nights.map((p) => p.venue_id)).size,
      built: over ? `${season}-12-31` : new Date().toISOString().slice(0, 10), date: `${season}-12-31`, nights, priced: priced.length,
      free: nights.filter((p) => p.price_status === 'free').length, soldOut: nights.filter((p) => p.event_status === 'sold_out').length,
      median: median(xs), p25: q(xs, 0.25), p75: q(xs, 0.75), min: xs.length ? Math.min(...xs) : null, max: xs.length ? Math.max(...xs) : null,
      under50: nights.filter((p) => (priceOf(p) ?? Infinity) <= 50).length, under100: nights.filter((p) => (priceOf(p) ?? Infinity) <= 100).length,
      over200: priced.filter((p) => p.price_from! > 200).length,
      boroughs, kinds, cheapest, liveSlugs,
      watch: { since: days[0] ?? null, days: days.length, tracked: changes.length, up, down, same, medianChangePct: median(changes), riseMedianPct: median(changes.filter((c) => c > 0)), newSoldOut },
      trend, late, risers,
      halloween: h && h.nights >= 20 ? { nights: h.nights, median: h.median_price, soldOutPct: Math.round((h.sold_out / h.nights) * 100) } : null,
      hist: edges.slice(0, -1).map((from, i) => ({ from, to: edges[i + 1], n: xs.filter((x) => x > from && x <= edges[i + 1]).length + (from === 0 ? xs.filter((x) => x === 0).length : 0) })),
    };
  })();
  return cache;
}
