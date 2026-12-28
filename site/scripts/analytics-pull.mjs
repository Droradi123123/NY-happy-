/**
 * Analytics pull (GitHub Actions, run by hand): Search Console, GA4, PageSpeed/CrUX and Bing Webmaster
 * data for yaynyc.com, written to report.json for the workflow to encrypt before it is committed. The
 * repository is public: nothing here is printed except which sources answered.
 *
 * Secrets: GOOGLE_SA_JSON + GA4_PROPERTY_ID (service account), GOOGLE_API_KEY (PageSpeed, CrUX),
 * BING_API_KEY (Bing Webmaster: traffic, queries, pages, crawl stats, crawl issues, submission quota, and
 * per-page crawl info for the Google core list). A missing secret skips that source.
 */
import { createSign } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const SITE = 'https://yaynyc.com';
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const out = { pulled: new Date().toISOString(), sources: {} };
const note = (k, v) => { out.sources[k] = v; console.log(`${k}: ${v}`); };

// ---- Google sign-in (service account) ----
const sa = JSON.parse(process.env.GOOGLE_SA_JSON || '{}');
const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
async function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const claims = b64({ iss: sa.client_email, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly' });
  const sig = createSign('RSA-SHA256').update(`${head}.${claims}`).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claims}.${sig}` }) });
  const j = await r.json();
  if (!j.access_token) throw new Error(`sign-in ${r.status}`);
  return j.access_token;
}
const post = async (url, body, headers) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) }); return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) }; };

if (sa.client_email) {
  const auth = { authorization: `Bearer ${await token()}` };

  // ---- Search Console: this 28 days vs the 28 before, by query, page, query+page, date, device, country ----
  const site = 'sc-domain:yaynyc.com';
  const gsc = async (startDate, endDate, dimensions, rowLimit = 5000, type = 'web') => {
    const r = await post(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, { startDate, endDate, dimensions, rowLimit, type, dataState: 'all' }, auth);
    return r.ok ? (r.j.rows ?? []).map((x) => ({ k: x.keys, c: x.clicks, i: x.impressions, p: Math.round(x.position * 10) / 10 })) : { error: r.status, message: r.j.error?.message };
  };
  const cur = [day(29), day(2)], prev = [day(57), day(30)];
  out.gsc = {
    range: cur, prevRange: prev,
    total: await gsc(...cur, []), totalPrev: await gsc(...prev, []),
    byDate: await gsc(day(90), day(2), ['date']),
    query: await gsc(...cur, ['query']), queryPrev: await gsc(...prev, ['query']),
    page: await gsc(...cur, ['page']), pagePrev: await gsc(...prev, ['page']),
    queryPage: await gsc(...cur, ['query', 'page'], 10000),
    device: await gsc(...cur, ['device']), country: await gsc(...cur, ['country'], 30),
    // the last 3 months, for the audit: intent groups, quick wins, cannibalization
    range90: [day(92), day(2)],
    query90: await gsc(day(92), day(2), ['query']), page90: await gsc(day(92), day(2), ['page']),
    queryPage90: await gsc(day(92), day(2), ['query', 'page'], 25000),
  };
  // Google Discover (Dec 26, 2026): it has no queries and no positions; the API accepts the dimensions date, page, country
  out.discover = { range: [day(92), day(1)], byDate: await gsc(day(92), day(1), ['date'], 5000, 'discover'), page: await gsc(day(92), day(1), ['page'], 5000, 'discover'),
    country: await gsc(day(92), day(1), ['country'], 30, 'discover') };
  note('discover', Array.isArray(out.discover.page) ? `ok (${out.discover.page.length} pages)` : `error ${out.discover.page.error}`);
  note('search_console', Array.isArray(out.gsc.query) ? `ok (${out.gsc.query.length} queries, ${out.gsc.page.length} pages)` : 'error');


  // ---- GA4 ----
  const prop = (process.env.GA4_PROPERTY_ID || '').trim();
  if (prop) {
    const ga = async (dimensions, metrics, extra = {}) => {
      const r = await post(`https://analyticsdata.googleapis.com/v1beta/properties/${prop}:runReport`, {
        dateRanges: [{ startDate: '28daysAgo', endDate: 'yesterday' }], dimensions: dimensions.map((name) => ({ name })), metrics: metrics.map((name) => ({ name })), limit: 2000, ...extra }, auth);
      return r.ok ? (r.j.rows ?? []).map((x) => [...(x.dimensionValues ?? []).map((d) => d.value), ...x.metricValues.map((m) => Number(m.value))]) : { error: r.status, message: r.j.error?.message };
    };
    const M = ['sessions', 'activeUsers', 'screenPageViews', 'engagementRate', 'averageSessionDuration', 'bounceRate'];
    out.ga4 = {
      metrics: M,
      total: await ga([], M),
      byDate: await ga(['date'], ['sessions', 'activeUsers'], { dateRanges: [{ startDate: '90daysAgo', endDate: 'yesterday' }] }),
      channel: await ga(['sessionDefaultChannelGroup'], M),
      sourceMedium: await ga(['sessionSourceMedium'], M),
      landing: await ga(['landingPagePlusQueryString'], M),
      page: await ga(['pagePath'], ['screenPageViews', 'activeUsers', 'userEngagementDuration']),
      device: await ga(['deviceCategory'], M),
      city: await ga(['city', 'country'], ['sessions']),
      newVsReturning: await ga(['newVsReturning'], ['activeUsers', 'sessions']),
      events: await ga(['eventName'], ['eventCount', 'totalUsers']),
      eventsByPage: await ga(['eventName', 'pagePath'], ['eventCount']),
      outbound: await ga(['linkDomain'], ['eventCount'], { dimensionFilter: { filter: { fieldName: 'eventName', stringFilter: { value: 'click' } } } }),
      // cross-cuts for the analyst report: where each source lands, what each source does, by day
      landingBySource: await ga(['sessionSource', 'landingPagePlusQueryString'], ['sessions', 'engagedSessions']),
      eventsByChannel: await ga(['sessionDefaultChannelGroup', 'eventName'], ['eventCount', 'totalUsers']),
      dateByChannel: await ga(['date', 'sessionDefaultChannelGroup'], ['sessions'], { dateRanges: [{ startDate: '90daysAgo', endDate: 'yesterday' }] }),
      cityBySource: await ga(['sessionDefaultChannelGroup', 'city'], ['sessions', 'engagedSessions']),
      // Dec 18 2026: the AI-assistant segment (chatgpt.com, perplexity.ai, gemini.google.com, claude.ai, copilot),
      // by landing page and by day, with engagement and ticket clicks, to compare before and after each agent change
      aiByLanding: await ga(['sessionSource', 'landingPage'], ['sessions', 'engagedSessions', 'screenPageViews', 'averageSessionDuration'], { dimensionFilter: { filter: { fieldName: 'sessionSource', stringFilter: { matchType: 'FULL_REGEXP', value: '.*(chatgpt|openai|perplexity|gemini\\.google|bard\\.google|claude\\.ai|anthropic|copilot|bing\\.com/chat).*' } } } }),
      aiByDate: await ga(['date', 'sessionSource'], ['sessions', 'engagedSessions'], { dateRanges: [{ startDate: '90daysAgo', endDate: 'yesterday' }], dimensionFilter: { filter: { fieldName: 'sessionSource', stringFilter: { matchType: 'FULL_REGEXP', value: '.*(chatgpt|openai|perplexity|gemini\\.google|bard\\.google|claude\\.ai|anthropic|copilot).*' } } } }),
      aiTickets: await ga(['sessionSource', 'pagePath'], ['eventCount'], { dimensionFilter: { andGroup: { expressions: [
        { filter: { fieldName: 'eventName', stringFilter: { value: 'ticket_click' } } },
        { filter: { fieldName: 'sessionSource', stringFilter: { matchType: 'FULL_REGEXP', value: '.*(chatgpt|openai|perplexity|gemini\\.google|claude\\.ai|copilot).*' } } }] } } }),
      // week after against week before the agent-readiness changes of Dec 18 2026 (docs/agent-readiness.md)
      agentWeeks: Object.fromEntries(await Promise.all([['before', '2026-12-11', '2026-12-17'], ['after', '2026-12-19', '2026-12-25']].map(async ([k, s, e]) => {
        const r = { dateRanges: [{ startDate: s, endDate: e }] };
        return [k, {
          range: [s, e],
          source: await ga(['sessionSource', 'sessionMedium'], ['sessions', 'engagedSessions', 'screenPageViews', 'averageSessionDuration'], r),
          landing: await ga(['sessionSource', 'landingPage'], ['sessions', 'engagedSessions'], { ...r, limit: 10000 }),
          tickets: await ga(['sessionSource', 'pagePath'], ['eventCount'], { ...r, limit: 10000, dimensionFilter: { filter: { fieldName: 'eventName', stringFilter: { value: 'ticket_click' } } } }),
        }];
      }))),
      // the magazine quizzes (since Dec 27, 2026), today's part-day included; scripts/quiz-report.mjs prints them
      quiz: await (async () => {
        const ev = { filter: { fieldName: 'eventName', stringFilter: { matchType: 'BEGINS_WITH', value: 'quiz_' } } };
        const on = { filter: { fieldName: 'pagePath', stringFilter: { matchType: 'BEGINS_WITH', value: '/magazine/' } } };
        const range = { dateRanges: [{ startDate: '2026-12-27', endDate: 'today' }] };
        const live = await post(`https://analyticsdata.googleapis.com/v1beta/properties/${prop}:runRealtimeReport`, { dimensions: [{ name: 'eventName' }], metrics: [{ name: 'eventCount' }], dimensionFilter: ev, limit: 50 }, auth);
        return {
          events: await ga(['pagePath', 'eventName'], ['eventCount', 'totalUsers'], { ...range, dimensionFilter: ev }),
          days: await ga(['date', 'pagePath', 'eventName'], ['totalUsers'], { ...range, dimensionFilter: ev, limit: 10000 }),
          pages: await ga(['pagePath'], ['screenPageViews', 'activeUsers', 'userEngagementDuration'], { ...range, dimensionFilter: on }),
          sources: await ga(['pagePath', 'sessionSource'], ['activeUsers'], { ...range, dimensionFilter: on }),
          live30min: live.ok ? (live.j.rows ?? []).map((x) => [x.dimensionValues[0].value, Number(x.metricValues[0].value)]) : { error: live.status },
        };
      })(),
      // events sent by the page scripts (Dec 28, 2026: lost until window.gtag was fixed on Dec 27), by day and page, today's part-day included
      scriptEvents: await ga(['date', 'eventName', 'pagePath'], ['eventCount', 'totalUsers'], { dateRanges: [{ startDate: '2026-12-26', endDate: 'today' }], limit: 5000,
        dimensionFilter: { filter: { fieldName: 'eventName', stringFilter: { matchType: 'FULL_REGEXP', value: 'menu_open|filter_use|sign_up|quiz_.*|install_.*|ticket_click|page_view' } } } }),
      hourOfDay: await ga(['hour'], ['sessions']),
      dayOfWeek: await ga(['dayOfWeek'], ['sessions']),
      browser: await ga(['browser', 'operatingSystem'], ['sessions']),
      // the last three days against the three before (short-term reads after a change or a holiday)
      recent: Object.fromEntries(await Promise.all([['last3', '3daysAgo', 'yesterday'], ['prev3', '6daysAgo', '4daysAgo']].map(async ([k, s, e]) => {
        const r = { dateRanges: [{ startDate: s, endDate: e }] };
        const ev = (name) => ({ ...r, dimensionFilter: { filter: { fieldName: 'eventName', stringFilter: { value: name } } } });
        return [k, {
          range: [s, e],
          total: await ga([], M, r),
          byDay: await ga(['date', 'sessionDefaultChannelGroup'], ['sessions', 'engagedSessions'], r),
          source: await ga(['sessionSource'], ['sessions', 'engagedSessions', 'screenPageViews'], r),
          landing: await ga(['sessionSource', 'landingPagePlusQueryString'], ['sessions', 'engagedSessions'], r),
          page: await ga(['pagePath'], ['screenPageViews', 'activeUsers'], r),
          tickets: await ga(['pagePath'], ['eventCount'], ev('ticket_click')),
          events: await ga(['eventName'], ['eventCount', 'totalUsers'], r),
          device: await ga(['deviceCategory'], ['sessions'], r),
          newVsReturning: await ga(['newVsReturning'], ['activeUsers', 'sessions'], r),
          hour: await ga(['hour'], ['sessions'], r),
        }];
      }))),
    };
    note('ga4', Array.isArray(out.ga4.total) ? 'ok' : `error ${out.ga4.total.error}`);
  } else note('ga4', 'GA4_PROPERTY_ID missing');
} else note('google', 'GOOGLE_SA_JSON missing');

// ---- PageSpeed Insights (lab, mobile) and CrUX (real users, origin) ----
const key = (process.env.GOOGLE_API_KEY || '').trim();
if (key) {
  const urls = ['/', '/happy-hours', '/happy-hours/now', '/parties', '/parties/halloween', '/bars/the-wren-nolita', '/blog/what-time-do-bars-close-in-nyc'];
  out.psi = [];
  for (const u of urls) {
    const r = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(SITE + u)}&strategy=mobile&category=performance&category=seo&key=${key}`);
    const j = await r.json().catch(() => ({}));
    const a = j.lighthouseResult?.audits ?? {};
    out.psi.push(r.ok ? { url: u, perf: j.lighthouseResult?.categories?.performance?.score, seo: j.lighthouseResult?.categories?.seo?.score,
      lcp: a['largest-contentful-paint']?.numericValue, cls: a['cumulative-layout-shift']?.numericValue, tbt: a['total-blocking-time']?.numericValue,
      field: j.loadingExperience?.metrics ? Object.fromEntries(Object.entries(j.loadingExperience.metrics).map(([k, v]) => [k, { p75: v.percentile, cat: v.category }])) : null }
      : { url: u, error: r.status, message: j.error?.message });
  }
  const c = await post(`https://chromeuxreport.googleapis.com/v1/records:queryRecord?key=${key}`, { origin: SITE, formFactor: 'PHONE' }, {});
  out.crux = c.ok ? Object.fromEntries(Object.entries(c.j.record?.metrics ?? {}).map(([k, v]) => [k, v.percentiles?.p75])) : { error: c.status, message: c.j.error?.message };
  note('pagespeed', `${out.psi.filter((x) => !x.error).length}/${urls.length} pages`);
  note('crux', c.ok ? 'ok' : `no data (${c.status})`);
} else note('pagespeed', 'GOOGLE_API_KEY missing');

// ---- Bing Webmaster ----
const bing = (process.env.BING_API_KEY || '').trim();
if (bing) {
  const call = async (m, extra = '') => {
    const r = await fetch(`https://ssl.bing.com/webmaster/api.svc/json/${m}?siteUrl=${encodeURIComponent(SITE + '/')}${extra}&apikey=${bing}`, { signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (!r) return { error: 'timeout' };
    const j = await r.json().catch(() => ({})); return r.ok ? j.d ?? j : { error: r.status, message: j.Message ?? j.message };
  };
  out.bing = { query: await call('GetQueryStats'), page: await call('GetPageStats'), traffic: await call('GetRankAndTrafficStats'), crawl: await call('GetCrawlStats') };
  note('bing', Array.isArray(out.bing.query) ? `ok (${out.bing.query.length} query rows)` : `error ${out.bing.query?.error ?? ''}`);
  // Dec 8 (owner request): the URLs Bing has trouble crawling (Url, HttpCode, Issues flags, InLinks, as Bing returns them)
  out.bing.crawlIssues = await call('GetCrawlIssues');
  note('bing_crawl_issues', Array.isArray(out.bing.crawlIssues) ? `${out.bing.crawlIssues.length} URLs` : `error ${out.bing.crawlIssues?.error ?? ''}`);
  // the daily and monthly URL submission quota left (search-ping.yml spends the daily one, the important pages first)
  out.bing.quota = await call('GetUrlSubmissionQuota');
  note('bing_quota', out.bing.quota?.DailyQuota !== undefined ? 'ok' : `error ${out.bing.quota?.error ?? ''}`);
  // per page: is it known to Bing and when was it last crawled, for the Google core list (sitemap.xml: the hubs, the
  // data pages, the holiday lists and guides), one at a time: Bing answers "ThrottleHost" to parallel calls
  const core = await fetch(`${SITE}/sitemap.xml`, { signal: AbortSignal.timeout(30000) }).then((r) => r.text()).catch(() => '');
  const locs = [...core.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).slice(0, 200);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const info = [];
  // a time budget: sitemap.xml grew from ~140 to ~1,240 URLs on Dec 21 and the Bing throttle waits then ran the job
  // past its 15-minute limit (the report was never written). Stop after 6 minutes; the next run reads the same order.
  const stopAt = Date.now() + 6 * 60 * 1000;
  for (const u of locs) {
    if (Date.now() > stopAt) break;
    let x;
    for (let t = 0; t < 4; t++) { x = await call('GetUrlInfo', `&url=${encodeURIComponent(u)}`); if (!/throttle/i.test(x?.message ?? '')) break; await wait(5000 * (t + 1)); }
    info.push({ url: u.replace(SITE, '') || '/', ...x });
    await wait(1200);
  }
  out.bing.urlInfo = info;
  note('bing_url_info', `${info.filter((x) => !x.error).length}/${info.length} pages answered (${locs.length} in the list)`);
} else note('bing', 'BING_API_KEY missing');

note('supabase_service_key', process.env.SUPABASE_SERVICE_KEY ? 'set' : 'missing');
writeFileSync('report.json', JSON.stringify(out));
