/**
 * Dec 18 2026 (agents): /happy-hours/now and /happy-hours/now/<neighborhood>. The build writes every happy hour that
 * runs today in New York (best deals first); the worker (worker/index.js) removes from the HTML the ones not on at
 * the minute of the request and rewrites the answer line with the count and the time, so what an agent or a
 * crawler reads is the list for that minute, not a list hidden by CSS. Neighborhood pages exist for the
 * neighborhoods with 3 or more happy hours on our list (a stable set of URLs, not one that changes by the day).
 */
import { allBars, allHoods, DAYS, DAY_NAME, type Bar } from './data';
import { rank, listPages } from './lists';

export const NOW_MIN = 3;
export const nyToday = () => DAYS[(new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })).getDay() + 6) % 7];

export async function nowHoods() {
  const bars = (await allBars()).filter((b) => !b.doubt);
  // only neighborhoods that have their own happy-hour page (/happy-hours/<slug>), which every now page links to
  const pages = new Set((await listPages()).filter((l) => l.kind === 'hood').map((l) => l.slug));
  return (await allHoods()).filter((h) => pages.has(h.slug)).map((h) => ({ ...h, bars: bars.filter((b) => b.hoodSlug === h.slug) }))
    .filter((h) => h.bars.length >= NOW_MIN).sort((a, b) => a.name.localeCompare(b.name));
}

export async function todays(hoodSlug?: string): Promise<{ list: Bar[]; day: string; dayName: string; dateLabel: string }> {
  const day = nyToday();
  const list = (await allBars()).filter((b) => !b.doubt && b.days.includes(day) && (!hoodSlug || b.hoodSlug === hoodSlug)).sort(rank);
  const dateLabel = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/New_York' });
  return { list, day, dayName: DAY_NAME[day], dateLabel };
}
