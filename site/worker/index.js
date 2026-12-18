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
    }
    if (bot) { try { logHit(ctx, request, bot, ua, new URL(request.url), response.status); } catch { /* never break a page */ } }
    return response;
  },
};
