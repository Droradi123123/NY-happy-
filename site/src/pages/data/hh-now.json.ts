/**
 * Dec 18 2026: the happy-hour windows the worker (worker/index.js) reads to serve /happy-hours/now and
 * /happy-hours/now/<neighborhood> with only the bars on at that minute, New York time: { slug: [hood slug, windows] },
 * windows as [day indexes (Mon 0), start minute, end minute] (null start: 11 AM, null end: midnight), as on the cards.
 */
import type { APIRoute } from 'astro';
import { allBars } from '../../lib/data';
import { barRow } from '../../lib/index';

export const GET: APIRoute = async () => {
  const bars = (await allBars()).filter((b) => !b.doubt);
  const out: Record<string, [string, unknown]> = {};
  for (const b of bars) { const r = barRow(b); out[r.s] = [r.h, r.w]; }
  return new Response(JSON.stringify({ built: new Date().toISOString(), bars: out }), { headers: { 'Content-Type': 'application/json' } });
};
