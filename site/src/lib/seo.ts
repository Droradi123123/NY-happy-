/**
 * Titles, descriptions and JSON-LD. Lessons carried over from HappyTLV (Search Console):
 * people search a bar by name, so the title starts with the name; the deal itself
 * ("$6 drafts", "2-for-1") is what Google's own listing never shows, so it goes in the
 * title when it is short; every description is built from the page's own facts.
 */
import { DAYS, DAY_NAME, ampm, daysLabel, dealLabel, windowLabel, type Bar, type Party, type Venue, cleanTitle, nightDate, nyTime, priceLabel, sentences, fmtDate } from './data';
import { headlineDrink } from './stats';

export const SITE = 'https://yaynyc.com';
const BRAND = ' | YaY NYC';
// the same word rules as the build gate (scripts/verify-build.mjs): whole words, simple plurals
const STOP = new Set(['in', 'at', 'the', 'a', 'an', 'of', 'and', 'for', 'on', 'to', 'by', 'with']);
const wordSet = (t: string) => new Set(t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’]/g, '').split(/[^a-z0-9$]+/).filter(Boolean));
const hasWord = (set: Set<string>, w: string) => set.has(w) || set.has(`${w}s`) || set.has(w.replace(/s$/, '')) || set.has(w.replace(/es$/, '')) || set.has(w.replace(/ies$/, 'y')) || set.has(w.replace(/y$/, 'ies'));
const hasAll = (t: string, kw: string) => { const got = wordSet(t); return [...wordSet(kw)].filter((w) => !STOP.has(w)).every((w) => hasWord(got, w)); };
/** a phrase cut at a word: no trailing punctuation or dangling little word ("... in NYC Every") */
const WEAK = /\s+(at|in|on|for|and|with|the|of|&|every|from|to|by|a|an|ft\.?|feat\.?|x|w\/|\+)$/i;
export const cutWords = (t: string) => { let x = t.replace(/[\s,:;·|–(-]+$/, ''); while (WEAK.test(x)) x = x.replace(WEAK, '').replace(/[\s,:;·|–(-]+$/, ''); return x; };
/** where a bracket that never closes opens, or -1 ("... Bars and Deals (Jan" -> the "(") */
const openAt = (t: string) => { const open: number[] = []; for (let i = 0; i < t.length; i++) { if (t[i] === '(' || t[i] === '[') open.push(i); else if ((t[i] === ')' || t[i] === ']') && open.length) open.pop(); } return open[0] ?? -1; };
// the little words a title may not end on; "by", "on" and "to" can close a phrase ("8 Happy Hours Close By") (the same list as the check in scripts/verify-build.mjs)
const DANGLING = /(?:\s+(?:and|or|in|at|for|from|with|the|of|a|an|near|&|\+)|\s*[,:;|(\[\-–—])+$/i;
const tidyEnd = (t: string) => t.replace(DANGLING, '') || t;
/** a cut title: an unclosed bracket goes with everything after it, then no dangling word is left at the end */
const closeCut = (t: string) => { const i = openAt(t); return cutWords(i > 0 ? t.slice(0, i) : t); };
/** a whole candidate: an empty "()" (a month stamp with no date behind it) and a bracket the source never closed go,
 *  the words stay; nothing dangles at the end */
const whole = (t: string) => { let x = t.replace(/\s*\(\s*\)/g, ''); for (let i = openAt(x); i >= 0; i = openAt(x)) x = x.slice(0, i) + x.slice(i + 1); return tidyEnd(x.replace(/\s+/g, ' ').trim()); };
const cutTo = (t: string, n: number) => { if (t.length <= n) return t; const ws = t.split(' '); let out = ''; for (const w of ws) { if ((out ? `${out} ${w}` : w).length > n) break; out = out ? `${out} ${w}` : w; } return closeCut(out); };
/**
 * The page title, at most 60 characters (what Google shows), never cut in the middle of a word:
 * the candidates come longest first; " | YaY NYC" goes first, then the next shorter candidate; when none
 * fits, the first is cut at a word boundary that keeps the target keyword; a name longer than that stays
 * whole (the build warns about it). What comes back never has an open bracket or a dangling last word.
 */
export function fitTitle(candidates: string[], keyword?: string, max = 60): string {
  const cs = candidates.map(whole).filter(Boolean);
  if (cs[0] && (cs[0] + BRAND).length <= max) return cs[0] + BRAND;
  for (const c of cs) if (c.length <= max && (!keyword || hasAll(c, keyword))) return c;
  const first = cs[0] ?? '';
  const ws = first.split(' ');
  for (let n = ws.length - 1; n > 0; n--) {
    const t = closeCut(ws.slice(0, n).join(' '));
    // never leave a lone word after a colon ("Halloween Parties NYC: 28")
    if (/:\s*\S+$/.test(t)) continue;
    if (t.length <= max && (!keyword || hasAll(t, keyword))) return t;
  }
  return first;
}
const cut = (s: string, n = 155) => { if (s.length <= n) return s; const c = s.slice(0, n - 1); return c.slice(0, c.lastIndexOf(' ')).replace(/[\s,.;:·-]+$/, '') + '…'; };

/** the search phrase a bar page targets; a chain's branches add their neighborhood */
export const barKeyword = (b: Bar, branch = false) => `${b.name}${branch ? ` ${b.hood}` : ''} happy hour`;
/** "4pm–7pm" -> "4–7pm" when both ends share am/pm (titles have about 60 characters) */
const compactWindow = (w: Bar['windows'][number]) => windowLabel(w).replace(/^(\d{1,2}(?::\d{2})?)(am|pm)–(\d{1,2}(?::\d{2})?)\2$/, '$1–$3$2');
// people search "<bar> menu" as often as "<bar> happy hour": "Happy Hour Menu" only when the page lists the items
const hasMenu = (b: Bar) => b.offers.length >= 2;
// the title format people search for a bar: "[Name] [Neighborhood]: Happy Hour, Hours & Menu"; "Hours"
// only when we have its opening hours, "Menu" only when the page lists the items; the deal leads the description
/** bar pages in Google's top 3 (Search Console, Nov 9, 2026): their titles are not changed without the owner */
const TOP3_BARS = new Set(['sing-sing-ave-a-east-village']);
export function barTitle(b: Bar, branch = false): string {
  const parts = ['Happy Hour', b.hours ? 'Hours' : null, hasMenu(b) ? 'Menu' : null].filter(Boolean) as string[];
  const what = parts.length === 1 ? 'Happy Hour Times' : `${parts.slice(0, -1).join(', ')} & ${parts[parts.length - 1]}`;
  const name = branch ? `${b.name} ${b.hood}` : b.name;
  // Nov 9, 2026 (weekly growth run): bar pages sat at Google positions 5 to 12 with a 0.5% click rate (17 clicks on
  // 3,339 impressions in 90 days). The title now leads with what the searcher asked, the price and the hours, read
  // from the bar's own site; a page that already ranks in the top 3 keeps its title.
  // Jan 2, 2027: a drink anyone can order on its own (not a taco, not a shot sold only with a beer)
  const from = headlineDrink(b);
  const price = b.dealKnown && !b.doubt && from !== null ? `Drinks from $${Number.isInteger(from) ? from : from.toFixed(2)}` : null;
  const w = b.windows[0];
  const sched = w && b.windows.length === 1 ? `${daysLabel(w.days)} ${compactWindow(w)}`.replace(/[–—]/g, '-') : null;
  const hooked = TOP3_BARS.has(b.slug) ? [] : [price && sched ? `${name} Happy Hour: ${price}, ${sched}` : '', price ? `${name} Happy Hour: ${price}` : '', sched ? `${name} Happy Hour: ${sched}` : ''];
  return fitTitle([
    ...hooked,
    branch ? '' : `${name} ${b.hood}: ${what}`,
    `${name}: ${what}`,
    branch ? '' : `${name} ${b.hood} Happy Hour`,
    `${name} Happy Hour`,
  ].filter(Boolean), barKeyword(b, branch)).replace(/ \| YaY NYC$/, '');
}
export function barDescription(b: Bar): string {
  const deal = dealLabel(b);
  const sched = b.windows.map((w) => `${daysLabel(w.days)} ${compactWindow(w)}`).join(', ');
  // Nov 10 (weekly growth run, bar pages at a 0.5% click rate): the times first, then the cleanest menu lines and the
  // date we read them; menu lines that read as a fragment of a sentence ("days a week Beer") are left out of the snippet
  const clean = b.offers.filter((o) => /^[A-Z0-9$]/.test(o.item.trim()) && o.item.length <= 40);
  const menu = clean.slice(0, 3).map((o) => `${o.item} ${o.price}`).join(', ');
  const checked = b.checked ? `Checked ${new Date(b.checked).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}.` : '';
  // opens with the focus phrase ("<name> happy hour"), then the times and the deal
  const bits = hasMenu(b) && menu
    ? [`${b.name} happy hour, ${b.hood}: ${sched}.`, `${menu}${b.offers.length > clean.slice(0, 3).length ? ' and more' : ''}.`, checked]
    : [`${b.name} happy hour, ${b.hood}: ${sched}.`, deal ? `The deal: ${deal}.` : b.source || b.website ? 'Times, a link to the bar\'s own menu and nearby deals.' : 'Times and nearby bars with listed deals.', checked];
  bits.push(b.subway ? `${b.subway.walk_min} min from ${b.subway.station} (${b.subway.lines.join(', ')}).` : '');
  return cut(bits.filter(Boolean).join(' '));
}

const SCHEMA_DAY: Record<string, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
export function barJsonLd(b: Bar, url: string) {
  const biz: Record<string, unknown> = {
    '@context': 'https://schema.org', '@type': b.category === 'restaurant' ? 'Restaurant' : 'BarOrPub',
    name: b.name, url,
    ...(b.address ? { address: { '@type': 'PostalAddress', streetAddress: b.address, addressLocality: b.borough ?? 'New York', addressRegion: 'NY', addressCountry: 'US' } } : {}),
    ...(b.onMap ? { geo: { '@type': 'GeoCoordinates', latitude: b.lat, longitude: b.lng } } : {}),
    ...(b.phone ? { telephone: b.phone } : {}),
    ...(b.priceRange && /^\$+$/.test(b.priceRange) ? { priceRange: b.priceRange } : {}),
    ...(b.cuisine ? { servesCuisine: b.cuisine } : {}),
    ...(b.booking ? { acceptsReservations: true } : {}),
    sameAs: [b.website, b.instagram ? (/^https?:/.test(b.instagram) ? b.instagram : `https://www.instagram.com/${b.instagram.replace(/^@/, '')}`) : null].filter(Boolean),
    // Dec 19, 2026: the page about this place, when its facts were last read, and the exact page they were read from
    mainEntityOfPage: { '@type': 'WebPage', '@id': url, ...(b.checked ? { dateModified: b.checked } : {}), ...(b.source ? { isBasedOn: b.source } : {}) },
  };
  if (b.hours) {
    biz.openingHoursSpecification = DAYS.filter((d) => b.hours![d]).map((d) => {
      const [o, c] = b.hours![d]!.split('-');
      return { '@type': 'OpeningHoursSpecification', dayOfWeek: `https://schema.org/${SCHEMA_DAY[d]}`, opens: o, closes: c === '24:00' ? '23:59' : c };
    });
  }
  // the happy hour is an offer with its own hours, not the opening hours
  biz.makesOffer = {
    '@type': 'Offer', name: `Happy hour at ${b.name}`, ...(dealLabel(b) ? { description: dealLabel(b) } : {}),
    itemOffered: {
      '@type': 'Service', name: 'Happy hour',
      hoursAvailable: (b.doubt === 'hours' ? [] : b.windows).filter((w) => w.start || w.end).map((w) => ({
        '@type': 'OpeningHoursSpecification', dayOfWeek: w.days.map((d) => `https://schema.org/${SCHEMA_DAY[d]}`),
        ...(w.start ? { opens: w.start } : {}), ...(w.end ? { closes: w.end === '24:00' ? '23:59' : w.end } : {}),
      })),
    },
  };
  return biz;
}

// ---------- dates (Jan 2, 2027): every date a page prints is the date its data was read, never the build time ----------
/** the newest of the check dates of the items a page shows, or null when it shows none */
export const newestCheck = (dates: (string | null | undefined)[]): string | null => dates.filter((d): d is string => !!d).sort().pop() ?? null;
/** "Last check Jan 1, 2027", or '' when there is no check date */
export const checkedLabel = (checked: string | null | undefined) => (checked ? `Last check ${fmtDate(checked)}` : '');
/** the month for a title, "Jan 2027": the month of the newest check itself, and only while that check is at most 31
 *  days old; else '' (fitTitle drops the empty brackets) */
export function monthStamp(checked: string | null | undefined, now = Date.now()): string {
  if (!checked || now - Date.parse(checked) > 31 * 864e5) return '';
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(checked) ? `${checked}T12:00:00Z` : checked).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'America/New_York' });
}
/** a list page's description: the focus phrase first, then the newest check date of what it lists (none when it lists
 *  nothing), then as many of the facts as fit in 160 characters (whole sentences, in order) */
export function freshDescription(focus: string, facts: string[], checked: string | null | undefined, min = 70): string {
  let d = `${focus[0].toUpperCase()}${focus.slice(1)}.${checked ? ` ${checkedLabel(checked)}.` : ''}`;
  for (const f of facts.filter(Boolean)) if (`${d} ${f}`.length <= 160) d = `${d} ${f}`;
  if (d.length < min) d = `${d} Times, prices and links to the source.`;
  return d.length > 160 ? cut(d, 160) : d;
}
/** a list page as schema.org CollectionPage: when its data last changed, and what is on it */
export function collectionLd(name: string, path: string, urls: string[], dateModified?: string | null) {
  return {
    '@context': 'https://schema.org', '@type': 'CollectionPage', name, url: `${SITE}${path}`,
    ...(dateModified ? { dateModified } : {}), isPartOf: { '@type': 'WebSite', name: 'YaY NYC', url: SITE },
    mainEntity: { '@type': 'ItemList', numberOfItems: urls.length, itemListElement: urls.slice(0, 100).map((u, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}${u}` })) },
  };
}
export function crumbs(items: [string, string][]) {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${path}` })),
  };
}
export function faqLd(faq: { q: string; a: string }[]) {
  return { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) };
}
export function itemList(name: string, urls: string[]) {
  return { '@context': 'https://schema.org', '@type': 'ItemList', name, numberOfItems: urls.length, itemListElement: urls.slice(0, 100).map((u, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}${u}` })) };
}

// ---------- parties ----------

/** the party's name as people search it: the title up to a colon or bar ("Boo Yourself") */
export const partyName = (p: Party) => {
  const t = cleanTitle(p.title).replace(/\s*[|·]\s*.*$/, '');
  // "BallDrop.com Presents: Lucille Yacht NYE Party Cruise": the name is what follows the presenter (Nov 10, 2026:
  // two cruises by one promoter shared the name "BallDrop.com Presents", and so a title)
  const m = t.match(/^[^:]*\bpresents?\s*:\s+(.+)$/i);
  return (m ? m[1] : t).replace(/:\s.*$/, '').trim();
};
/** the party's name as a target phrase: whole when short, cut at a word at about 40 characters */
export const partyKey = (p: Party) => cutTo(partyName(p), 40).replace(/[\s,;:@&\-–(]+$/, '');
const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** the title already names the venue ("New Year's Eve at Musica", "Capitale"): "at Musica" is not said twice */
const namesVenue = (t: string, v: Venue | null) => !!v && norm(t).includes(norm(v.name.replace(/\s*\(.*\)$/, '')));
/** a New Year's Eve night whose listing title is only the venue or a room ("Tavern 29", "Superior Ingredients Roof"):
 *  the page says what it is. Only for nights on December 31 that carry the nye theme. */
export const nyeSuffix = (p: Party) => (p.themes.includes('nye') && p.night_date.endsWith('-12-31') && !/new year|\bnye\b|ball drop|countdown/i.test(p.title) ? " New Year's Eve Party" : '');
/** crowded: another party has the same name that night, so the venue is what tells them apart and stays in */
export function partyTitle(p: Party, v: Venue | null, crowded = false, keyword?: string): string {
  const t = cleanTitle(p.title).replace(/\s*[|·]\s*.*$/, '') + nyeSuffix(p);
  const d = nightDate(p.night_date, { month: 'short', day: 'numeric' });
  const name = partyName(p) + nyeSuffix(p);
  // "at <venue>" unless the title already names it
  const where = (x: string) => (namesVenue(x, v) || !v ? `${x}, ${d}` : `${x} at ${v.name}, ${d}`);
  return fitTitle([`${where(t)}: Tickets, Time, Lineup`, where(t), crowded && v ? where(name) : `${t}, ${d}`,
    // a long name: cut at a word, the date stays (two nights of one party never share a title)
    crowded && v ? `${cutTo(name, 60 - v.name.length - d.length - 6)} at ${v.name}, ${d}` : `${cutTo(t, 60 - d.length - 2)}, ${d}`, `${cutTo(name, 60 - d.length - 2)}, ${d}`], keyword).replace(/ \| YaY NYC$/, '');
}
export function partyDescription(p: Party, v: Venue | null): string {
  const lead = p.copy?.about ? sentences(p.copy.about)[0] : undefined;
  return cut([
    `${partyName(p)}${nyeSuffix(p)}${namesVenue(partyName(p), v) ? '' : ` at ${v?.name ?? 'a NYC venue'}`}${p.neighborhood ? `, ${p.neighborhood}` : ''}: ${nightDate(p.night_date, { weekday: 'long', month: 'short', day: 'numeric' })}${nyTime(p.doors_at ?? p.starts_at) ? `, doors ${nyTime(p.doors_at ?? p.starts_at)}` : ''}.`,
    // price and age before the copy sentence: the snippet is cut at 155 characters and 490 of 497 lost them (Nov 26)
    `${priceLabel(p)}${p.age_min ? `, ${p.age_min}+` : ''}.`,
    lead ?? '',
    // a short listing still gets a useful snippet (search engines want 70+ characters)
  ].filter(Boolean).join(' ').replace(/^(.{0,69})$/s, '$1 Doors, age, tickets and how to get there.'));
}
/** "123 Main St, Brooklyn, NY 11211, United States" as a schema.org PostalAddress (street, locality, zip) */
export function postalAddress(v: Venue) {
  const a = (v.address ?? '').replace(/,?\s*(United States|USA)$/, '');
  const zip = a.match(/\b(1\d{4})\b/)?.[1];
  const locality = v.borough === 'Manhattan' || !v.borough ? 'New York' : v.borough.replace(/^The /, '');
  return { '@type': 'PostalAddress', streetAddress: a.split(',')[0].trim(), addressLocality: locality, addressRegion: 'NY', ...(zip ? { postalCode: zip } : {}), addressCountry: 'US' };
}
/** image: a freely licensed photo of the venue itself, when we hold one (never a street or neighborhood stand-in) */
/** an instant as New York local time with its offset ("2026-12-31T22:00:00-05:00"): the calendar date a reader of the
 *  markup sees is then the night's own date (in UTC, 439 of 497 nights carried the next day's date; Nov 26) */
export function nyIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const f = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset' }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${f.year}-${f.month}-${f.day}T${f.hour}:${f.minute}:${f.second}${(f.timeZoneName ?? 'GMT-05:00').replace('GMT', '') || '+00:00'}`;
}
export function partyJsonLd(p: Party, v: Venue | null, url: string, image: string | null = null) {
  return {
    '@context': 'https://schema.org', '@type': 'MusicEvent', name: cleanTitle(p.title), url,
    startDate: nyIso(p.starts_at), ...(p.ends_at ? { endDate: nyIso(p.ends_at) } : {}), ...(p.doors_at ? { doorTime: nyIso(p.doors_at) } : {}),
    eventStatus: `https://schema.org/${{ scheduled: 'EventScheduled', postponed: 'EventPostponed', rescheduled: 'EventRescheduled', cancelled: 'EventCancelled', sold_out: 'EventScheduled' }[p.event_status] ?? 'EventScheduled'}`,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    ...(p.copy?.about ? { description: p.copy.about } : {}),
    ...(image ? { image: [image] } : {}),
    location: { '@type': 'Place', name: v?.name, ...(v?.address ? { address: postalAddress(v) } : {}), ...(v?.lat ? { geo: { '@type': 'GeoCoordinates', latitude: v.lat, longitude: v.lng } } : {}) },
    ...(p.performers.length ? { performer: p.performers.map((n) => ({ '@type': 'PerformingGroup', name: n })) } : {}),
    ...(p.organizer ? { organizer: { '@type': 'Organization', name: p.organizer } } : {}),
    offers: { '@type': 'Offer', url: p.ticket_url, ...(p.price_status === 'free' ? { price: 0, priceCurrency: 'USD' } : p.price_from !== null && p.price_from > 0 ? { price: p.price_from, priceCurrency: 'USD' } : {}), availability: `https://schema.org/${p.event_status === 'sold_out' ? 'SoldOut' : 'InStock'}`, ...(p.ticket_vendor ? { seller: { '@type': 'Organization', name: p.ticket_vendor } } : {}) },
    ...(p.price_status === 'free' ? { isAccessibleForFree: true } : {}),
    ...(p.age_min ? { typicalAgeRange: `${p.age_min}-` } : {}),
    ...(p.genres.length ? { keywords: p.genres.join(', ') } : {}),
    ...(p.last_checked ? { dateModified: p.last_checked } : {}),
  };
}
export { DAY_NAME, ampm };
