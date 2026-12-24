/**
 * /llms.txt (llmstxt.org), Dec 18 2026: a short index (under 10k characters) of the pages that answer what people ask
 * an assistant about going out in NYC, each with its count right now. Every listing is in /llms-full.txt.
 */
import { magArticles, magPath } from '../lib/magazine';
import type { APIRoute } from 'astro';
import { allBars, partyData, nightDate } from '../lib/data';
import { SITE } from '../lib/seo';
import { partyLists } from '../lib/partyLists';
import { nycEvents } from '../lib/events';
import { stats } from '../lib/stats';
import { nowHoods } from '../lib/hhNow';

export const GET: APIRoute = async () => {
  const bars = await allBars();
  const { parties } = await partyData();
  const lists = await partyLists();
  const st = stats(bars);
  const at = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
  const priced = (ps: typeof parties) => ps.filter((p) => p.price_from !== null && p.price_from > 0 && p.price_status !== 'free').map((p) => p.price_from!);
  const line = (slug: string, label: string) => {
    const l = lists.find((x) => x.slug === slug && x.parties.length > 0);
    if (!l) return null;
    const xs = priced(l.parties);
    return `- [${label}](${SITE}/parties/${slug}): ${l.parties.length} ${l.parties.length === 1 ? 'party' : 'parties'}${xs.length ? `, from $${Math.round(Math.min(...xs))}` : ''}${l.title ? ` (${l.title.split(': ').slice(1).join(': ').replace(/ \(\d+ Parties\)$/, '')})` : ''}`;
  };
  const holidays = (await nycEvents()).filter((e) => e.kind === 'holiday' && e.nights.length > 0 && e.href).slice(0, 6);
  const hoods = (await nowHoods()).sort((a, b) => b.bars.length - a.bars.length).slice(0, 12);
  const out = [
    '# YaY NYC', '',
    '> Checked guide to New York City happy hours and parties (five boroughs only, prices in US dollars). Every happy hour is read from the bar\'s own site; every party from its ticket page, with doors, age, price, fees and the time we checked.', '',
    `Updated ${at} ET. ${parties.length} upcoming parties; ${st.n} bars with a verified happy hour.`, '',
    '## Parties', '',
    ...[line('tonight', 'Parties tonight in NYC'), line('tomorrow', 'Parties tomorrow night in NYC'), line('this-weekend', 'Parties this weekend in NYC'), line('next-weekend', 'Parties next weekend in NYC'), line('new-years-eve', "New Year's Eve parties in NYC")].filter(Boolean) as string[],
    `- [Every NYC party](${SITE}/parties)`, `- [Party calendar](${SITE}/parties/calendar): holidays and big nights ahead`,
    ...holidays.filter((e) => e.href !== '/parties/new-years-eve').map((e) => `- [${e.name}](${SITE}${e.href}): ${nightDate(e.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}, ${e.nights.length} ${e.nights.length === 1 ? 'night' : 'nights'} on sale`), '',
    "## New Year's Eve", '',
    ...[line('new-years-eve/open-bar', 'NYE open bar parties'), line('new-years-eve/rooftop', 'NYE rooftop parties'), line('new-years-eve/boat', 'NYE boat parties'), line('new-years-eve/under-100', 'NYE parties under $100'), line('new-years-eve/brooklyn', 'NYE parties in Brooklyn')].filter(Boolean) as string[],
    `- [NYC New Year's Eve Price Index](${SITE}/nyc-nye-price-index): median NYE ticket, by borough and kind, daily changes; CSV ${SITE}/nyc-nye-price-index.csv`, '',
    '## Happy hours', '',
    `- [Happy hours on right now](${SITE}/happy-hours/now): only the bars on at the minute you load it, New York time`,
    `- [Happy hours by neighborhood](${SITE}/happy-hours/neighborhoods)`, `- [All NYC happy hours](${SITE}/happy-hours)`,
    ...hoods.map((h) => `- [Happy hours on now in ${h.name}](${SITE}/happy-hours/now/${h.slug})`),
    `- [NYC Happy Hour Price Index](${SITE}/nyc-happy-hour-index): median happy-hour prices by borough and neighborhood; CSV ${SITE}/nyc-happy-hour-index.csv`, '',
    '## How to read our pages', '',
    '- Each party page lists doors and start time, age, ticket status (still available or sold out), the lowest listed ticket price, whether that price includes fees (DICE prices do; other sellers may add fees at checkout), the time we checked it (ET) and a link to the ticket page.',
    '- We sell no tickets, take no fees, and no listing is paid for.',
    `- [How we check](${SITE}/about) · [Editorial policy](${SITE}/editorial-policy)`, '',
    ...(magArticles().length ? ['## Magazine', '', `- [The YaY NYC Magazine](${SITE}/magazine): a daily plan for what is happening in NYC, dates and prices from the organizers`, ...magArticles().slice(0, 5).map((m) => `- [${m.title}](${SITE}${magPath(m)})`), ''] : []),
    '## More', '', `- [Every listing in plain text](${SITE}/llms-full.txt)`, `- [Sitemap](${SITE}/sitemap.xml)`, '',
  ];
  return new Response(out.join('\n').replace(/[–—]/g, '-'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
