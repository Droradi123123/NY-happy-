// Permanent redirects to the one version of each page Google should keep: http:// to https://
// (Search Console showed 113 pages indexed under http:// on Oct 19, 2026), and a trailing slash to the
// page without one (the static assets answer that with a temporary 307, Oct 29).
// Everything else is served from the static assets exactly as before.
//
// Dec 18 2026: requests from AI assistants and their crawlers are logged (bot, kind, path, status, time) to
// Supabase table ai_bot_hits through the insert-only function log_ai_hit, after the response is sent
// (ctx.waitUntil), so logging never slows or breaks a page. ChatGPT-User, Claude-User and Perplexity-User are
// fetches made while answering a real person; the search bots build the assistants' indexes.
const AI_BOTS = [
  // [pattern, name, kind]
  [/ChatGPT-User/i, 'ChatGPT-User', 'user'],
  [/OAI-SearchBot/i, 'OAI-SearchBot', 'search'],
  [/GPTBot/i, 'GPTBot', 'training'],
  [/Perplexity-User/i, 'Perplexity-User', 'user'],
  [/PerplexityBot/i, 'PerplexityBot', 'search'],
  [/Claude-User/i, 'Claude-User', 'user'],
  [/Claude-SearchBot/i, 'Claude-SearchBot', 'search'],
  [/ClaudeBot/i, 'ClaudeBot', 'training'],
  [/MistralAI-User/i, 'MistralAI-User', 'user'],
  [/DuckAssistBot/i, 'DuckAssistBot', 'search'],
  [/Google-Extended|GoogleOther|Google-CloudVertexBot/i, 'Google-AI', 'other'],
  [/meta-externalagent|meta-externalfetcher/i, 'Meta-AI', 'other'],
  [/Applebot/i, 'Applebot', 'search'],
  [/Amazonbot/i, 'Amazonbot', 'other'],
  [/YouBot/i, 'YouBot', 'search'],
  [/CCBot/i, 'CCBot', 'training'],
  [/Bytespider/i, 'Bytespider', 'training'],
  // Jan 2 2027: the two search engines' page crawlers, to see how often they fetch us. Not AI assistants: kind
  // 'other', and any AI count leaves out bot in ('Googlebot', 'bingbot')
  [/Googlebot\//i, 'Googlebot', 'other'],
  [/bingbot/i, 'bingbot', 'other'],
];
const LOG_URL = 'https://zqfscuwkxcoktpjhaebv.supabase.co/rest/v1/rpc/log_ai_hit';
const PUBLIC_KEY = 'sb_publishable_JxdYGXYsOzPNAC9avS8wfA_SExSJIHc'; // public, can only call log_ai_hit

function aiBot(ua) {
  for (const [re, name, kind] of AI_BOTS) if (re.test(ua)) return { name, kind };
  return null;
}

function logHit(ctx, request, bot, ua, url, status) {
  const cf = request.cf || {};
  const body = JSON.stringify({
    p_bot: bot.name, p_kind: bot.kind, p_ua: ua, p_path: url.pathname, p_status: status,
    p_country: cf.country || null, p_colo: cf.colo || null,
    p_verified: cf.verifiedBotCategory ? true : (cf.botManagement && cf.botManagement.verifiedBot) ?? null,
  });
  ctx.waitUntil(fetch(LOG_URL, {
    method: 'POST',
    headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${PUBLIC_KEY}`, 'Content-Type': 'application/json' },
    body,
  }).catch(() => {}));
}

// Dec 18 2026: /happy-hours/now and /happy-hours/now/<neighborhood>. The build lists every happy hour that runs today;
// here the bars that are not on at this minute (New York time) are removed from the HTML itself, and the answer line
// is rewritten with the count and the time. Windows come from /data/hh-now.json (built with the page), kept for 5 minutes.
const NOW_PATH = /^\/happy-hours\/now(?:\/([a-z0-9-]+))?$/;
let nowCache = null;
async function nowData(env, request) {
  if (nowCache && Date.now() - nowCache.at < 300000) return nowCache.data;
  const r = await env.ASSETS.fetch(new Request(new URL('/data/hh-now.json', request.url)));
  if (!r.ok) return null;
  nowCache = { at: Date.now(), data: await r.json() };
  return nowCache.data;
}
function nyNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', month: 'short', day: 'numeric' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday), min: Number(p.hour) * 60 + Number(p.minute), label: `${p.weekday}, ${p.month} ${p.day}` };
}
// the same rule as the cards (scripts/explorer.ts hhAt): minute the happy hour ends, or null when it is not on
function endsAt(w, day, m) {
  for (const [days, s0, e0] of w) {
    const s = s0 ?? 660, e = e0 ?? 1440;
    if (e > s) { if (days.includes(day) && m >= s && m < e) return e; }
    else { if (days.includes(day) && m >= s) return e + 1440; if (days.includes((day + 6) % 7) && m < e) return e; }
  }
  return null;
}
function startsLater(w, day, m) {
  let first = null;
  for (const [days, s0] of w) { const s = s0 ?? 660; if (days.includes(day) && s > m && (first === null || s < first)) first = s; }
  return first;
}
const clock = (m) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`; };
async function onNow(response, env, request, hood) {
  const data = await nowData(env, request);
  if (!data || !response.ok) return response;
  const t = nyNow();
  const on = new Set(), later = new Map();
  for (const [slug, [h, w]] of Object.entries(data.bars)) {
    if (hood && h !== hood) continue;
    if (endsAt(w, t.day, t.min) !== null) on.add(slug);
    else { const s = startsLater(w, t.day, t.min); if (s !== null) later.set(slug, s); }
  }
  // nothing on right now: keep the ones that start later today, said so
  const keep = on.size ? on : new Set(later.keys());
  const firstLater = later.size ? Math.min(...later.values()) : null;
  let place = 'NYC';
  const out = new HTMLRewriter()
    .on('[data-answer][data-now]', { element(el) {
      place = el.getAttribute('data-place') || 'NYC';
      const when = `${t.label}, ${clock(t.min)} ET`;
      el.setInnerContent(on.size
        ? `${on.size} happy ${on.size === 1 ? 'hour is' : 'hours are'} on right now in ${place} (${when}).${later.size ? ` ${later.size} more start later today.` : ''}`
        : later.size ? `No happy hours are on right now in ${place} (${when}). ${later.size} start later today, the first at ${clock(firstLater)}; they are listed below.`
        : `No happy hours are on right now in ${place} (${when}), and none start later today.`);
    } })
    .on('article.xcard[data-s]', { element(el) { if (!keep.has(el.getAttribute('data-s'))) el.remove(); } })
    .transform(response);
  const headers = new Headers(out.headers);
  headers.set('Cache-Control', 'public, max-age=60');
  return new Response(out.body, { status: out.status, headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const ua = request.headers.get('user-agent') || '';
    const bot = aiBot(ua);
    let response;
    if (url.hostname === 'yaynyc.com' && (url.protocol === 'http:' || (url.pathname.length > 1 && url.pathname.endsWith('/')))) {
      url.protocol = 'https:';
      url.pathname = url.pathname.replace(/\/+$/, '') || '/';
      response = Response.redirect(url.toString(), 301);
    } else {
      response = await env.ASSETS.fetch(request);
      const m = url.pathname.match(NOW_PATH);
      if (m && request.method === 'GET') { try { response = await onNow(response, env, request, m[1] || null); } catch { /* serve the built page */ } }
    }
    if (bot) { try { logHit(ctx, request, bot, ua, new URL(request.url), response.status); } catch { /* never break a page */ } }
    return response;
  },
};
