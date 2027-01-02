# Growth log

One entry per weekly growth run (scheduled Claude session, Mondays). Aggregates only: this repository is
public, so no search queries, no visitor data and no raw rows go here (those stay in the encrypted report).

## 2027-01-02 (Google investigation: six investigators, four fixers)

Owner's ask: find why Google still shows almost nothing while other sources bring over 1,000 visits a day, and fix
what can be fixed on the site. No outreach emails.

- **What happened (agreed by the investigators).** Impressions went from 811 on Oct 24 to 27 on Oct 25. Google dropped
  pages without reading them again (/about, /privacy and others flipped to "crawled, not indexed" with crawl dates of
  Oct 15 to 17), so no edit of ours did it. Most likely: a site-level judgement of an 11-day-old domain with about
  1,400 templated URLs and no links. Not proven; "test ended" and "quality call" cannot be told apart from our side.
- **Ruled out.** A technical fault (a Googlebot user agent gets the same bytes as Chrome, 200, self canonical, no
  challenge, real 404s); the redesign and title changes of Oct 22 to 24; our own noindex rules (first one Oct 27);
  slices and artist pages (shipped Oct 29 and 30). Bing was rising the same week and now holds about 1,965 pages.
- **What slowed recovery.** Google's scope changed eight times in eight weeks (Oct 27, 29, 31, Nov 6, 10, 14, Dec 3,
  21) while Google re-read almost nothing: "Excluded by noindex" stood at 138 on Dec 21, and 30 of 40 sampled refused
  pages were last read in October. So neither the cut of Dec 3 nor the widening of Dec 21 was ever tested.
- **Corrections to earlier entries.** "No site change that day" is wrong in detail (three deploys on Oct 24, eleven
  commits on Oct 25), the conclusion holds. The domain has a past: Bing first saw the home page in 2017 and Search
  Console held a sitemap from 2018; what the old site was is unknown. "The first known link" is outdated: a music site
  links the New Year's Eve date page (10 referral sessions), and Bushwick Daily ran a story on the happy-hour index
  around Dec 17 (a link is not confirmed).

### Shipped (one round, one build)

1. **Google's scope, settled once and frozen until Feb 27.** `SEEN` (pages Google itself has shown) decides Google's
   scope; visits from ChatGPT no longer do. Party nights, slices, date pages, weekday lists and attractions are offered
   to Google only when it has shown them; no more flip 14 days before a night. sitemap.xml: 1,113 to 768 URLs
   (bars 416, venues 99, blog 75, happy-hour lists 63, party lists 38, near 24, the rest 53). Bing and AI assistants
   keep everything (sitemap-full.xml 1,513). **Do not edit lib/indexScope.ts or googleFocus.ts before Feb 27.** Return
   rule: when 30% of a 100-page core sample is indexed, re-open party nights within 14 days, then more.
2. **Old URLs never land on a closed page.** 349 ended-night redirects changed target (36 of them with past Google
   impressions); URLs Google has shown keep redirecting with no age limit; the December guide and six nightlife
   guides that had left the build get a 301; `guide-slugs.json` fails the build if a published guide disappears.
3. **Dates and claims are true.** "Updated" is the newest check date of what the page shows, never the build time:
   pages stamped with today's date 2,373 to 600, "refreshes daily" 2,373 to 0, descriptions with the build date 642
   to 0, month stamps in titles 526 to 162 (only where the data is from that month), titles cut inside a bracket 35 to
   0, deal-count overclaims 68 to 0. sitemap lastmod: URLs dated today 382 to 3. About, editorial policy and contact
   state the real re-read cadence; "expert" and "YayNYC" are gone; the home line reads "Quick links".
4. **Bar pages say only what is known** (Google's 422): field narration 254 to 0, the "what do reviews say" question
   419 to 0, contradictions 10 to 0, median FAQ questions 5 to 2. 252 pages now have no About block: watch Bing.
5. **Wrong photos.** 87 Commons files removed from 27 bars and 7 clubs (a butterfly for Monarch, a Goya print for El
   Coco, a rehearsal photo for LOLITA, whose owner asked twice). Cause: a name match accepted any file whose title held
   the bar's name. `img_ingest` now also needs the title or description to name New York and a bar or restaurant.
6. **Internal links.** Report and train-line links became buttons (query-string URLs 1,338 to about 0 once bar pages
   rebuilt), guide blocks on list and near pages, home rows chosen by evidence, twin pages link the page that owns the
   search, 18+ guide inlinks 2 to 16, party-list link clouds 83 to 14 links.
7. **Measuring Google itself.** The worker now logs Googlebot and bingbot hits (view `search_crawler_daily`; they stay
   out of `ai_bot_daily`). This answers within days whether Google is crawling at all.

### Not done, and why
- Named editor, founder profile, social accounts, a line on AI-assisted writing: need the owner's answers.
- Sister-site footer links on every page (since Dec 22, no rel): owner's earlier decision; proposed to keep them on
  the home page and /about only.
- 15 visitor reports were unread (9 genuine; two party tips expired before anyone read them). The queue joins the
  weekly run.
- Top-15 page rewrites (first-screen picks, photos), Presidents' Day weekend and Lunar New Year pages, a fixed dated
  edition of the happy-hour index: next rounds, after the freeze proves or disproves the scope bet.

### Measure
- Jan 4, Jan 18, Feb 1, Feb 27: index check (indexed share of the core sample), "Excluded by noindex" (rising means
  Google saw the scope), Googlebot hits a day from `search_crawler_daily`, impressions a day.
- Bing and ChatGPT landings for two weeks: they read the same dates and the shorter bar pages.
- If nothing moves after Google has re-read the pages, the limit is links and age, not the pages.

## 2027-01-01 (New Year's Eve price wrap-up)

- Final numbers (daily watch, Nov 9 to Dec 31): the same 64 nights rose from a median of $83 to $95 (+15%), after a
  high of $108 on Dec 10. Final median $70 across 117 priced nights (148 nights, 128 venues); 62% had a ticket at
  $100 or less. Brooklyn $55, Manhattan $79 (Queens: 6 nights, not ranked). 59 of 107 tracked nights rose, 9 fell,
  39 ended unchanged. After Dec 15: 47 of 101 rose, 8 fell, 4 of them by half or more.
- Shipped: /nyc-nye-price-index key findings now carry the mid-December high and the last two weeks (computed), and a
  borough is ranked only on 10 nights or more. Found and fixed a build stopper: from 10 AM on Jan 1 the finished
  New Year's Eve hub lost "NYC" from its description and every deploy failed. Checked live on Jan 2.
- Press: 10 wrap-up replies written as drafts in the existing threads. The owner decided on Jan 2 not to send more
  outreach emails for now, so they stay unsent. No reply to the Dec 12 neighborhood pitches (one automatic receipt).
- Links: the first known link from another site, a bar-industry blog post of Dec 17 that cites and links the price
  index. No press referrals in GA4 (28 days to Dec 31).
- Next (owner, Jan 2): a team of agents investigates why Google still shows almost nothing, and ships what it can.

## 2026-12-31 (owner: why are the pages still not in Google)

- Search Console coverage (to Dec 28): 92 indexed (Dec 21: 120), 1,863 not indexed (1,076). The jump is one line,
  "discovered, not indexed" 51 -> 802, right after the Dec 21 widening: Google took the addresses and has not fetched
  them. "Crawled, not indexed" 674 -> 706. Impressions 0 to 6 a day.
- Index check Dec 31: 1 of 127 indexed (the home page, crawled Dec 30); 12 of 12 magazine and 12 of 12 party pages
  unknown. Of 40 sampled pages read and refused, 30 were last read in October, so most changes since then are unseen.
- Not technical: robots, canonical, robots meta and sitemaps read clean again. Still no known link from another site.
- Decide on Jan 4: if the 802 are still not fetched, the widening did not help (lib/sitemap.ts googleRows).

## 2026-12-28 (weekly run)

- Data (GA4 28 days to Dec 27): ~6,800 sessions, but ~1,090 are the Boardman, OR servers (counted as Google) and ~600
  are "direct" from Beijing with no engagement at all, so real visits are ~5,100. ChatGPT ~3,490 (~3,440 on
  Dec 20). Last 7 days against the 7 before: AI assistants ~1,015 vs ~760 (+33%). Ticket
  clicks ~1,410 from ~940 users (Dec 20: ~1,230 from ~830), ~1,120 of them from ChatGPT.
- New Year's Eve is 45% of ChatGPT's landings (~1,570 of ~3,490) and 61% of its ticket clicks (~690 of ~1,130). It ends
  on Friday: single party pages for other nights bring ~940, party lists ~355, date pages ~220, guides ~190.
- Google (Search Console, 28 days to Dec 26): 42 impressions, 3 clicks (28 days before: 66 and 13); 1 of 103 sampled
  pages indexed on Dec 26. The Dec 21 widening shows nothing yet; measure on Jan 4 and Jan 18.
- Bing: ~3,100 impressions and 54 clicks in 28 days against ~1,240 and 26 before; last 7 days ~750 and 17 (week before
  ~850 and 11); 1,965 pages indexed (Dec 19: 1,784). The 18+ clubs guide is its best page (~130 impressions, position 4, 8 clicks).
- Magazine: about a dozen landings in its first four days; too early to judge (Jan 11 and Jan 25).
- Opportunities: (1) keep the New Year's Eve visitors after midnight (how many still come after a holiday is not
  measured: the Nov 23 Halloween figure covers a window that includes Halloween itself); (2) the nights after it: January 216 nights on sale (37 on Jan 15 to 18), February 92 (22 on
  Presidents' Day weekend); (3) 18+ nights: 86 ChatGPT landings and Bing position 4 on one guide, with 7 nights listed.
- Found with a build dated Jan 2: the New Year's Eve page would have said "no parties are listed" and asked every engine to
  drop it, and the price index would have read "median $52 across 1 nights" next to "Halloween 2027".
- Shipped: the season keeps its final numbers (view site_nye_nights, price history kept). From 10 AM on Jan 1 the hub
  becomes "2026 in numbers, and what is on now" (12 parties of the weekend first, open to search), its slices say the
  night is over and show the weekend, and the price index and the press page turn to final numbers in the past tense.
  Until 10 AM the hub still lists the parties that are running. Checked with builds dated Jan 1 4:20 AM and Jan 2.
- Parties run the same day: 14 new nights added, 12 published, 2 rejected, 8 held nights released; 465 upcoming published.
- The first Cloudflare build of this change failed after a minute (its log is only in Cloudflare; the same commit passed
  every check on GitHub); a second build passed and is live.
- Watch: the hub on Jan 1 after 10 AM, ChatGPT landings without New Year's Eve, January date pages.

## 2026-12-26 (owner: why are we not in Google; articles for Discover)

- Search Console coverage (to Dec 21): 239 pages indexed on Nov 12, 120 on Dec 21; 674 "crawled, currently not
  indexed"; 0 to 5 impressions a day since Oct 25 (Oct 16 to 24: 401 to 1,359 a day). Index check on Dec 26: 1 of 103
  sampled pages indexed (the home page), 68 "unknown to Google", all 4 live magazine articles among them. Discover:
  0 impressions ever.
- Not technical: robots, status, canonical and sitemaps read clean (sitemap.xml read by Google Dec 21, no errors; home
  crawled Dec 25). No manual action (owner, Dec 12). No link from another site known yet. Reading: trust in a new
  domain, a judgement and not a proven cause. The Dec 21 widening is not in this data; measure on Jan 4 and Jan 18.
- Shipped for Discover: 16:9 photo of 1200px, publish time with time zone, a story headline (`discover_title`), photos
  in the magazine feed, a New Year's Eve ticket price story from our own daily record (90 parties, 36 up, 5 down), a
  Christmas tree article for Dec 31, Discover numbers in the analytics pull and rules in the magazine skill.
- Data fixed: 15 bars whose discount on one thing read as "everything" (item and page text), and 43 bars whose prices were paired with the neighbouring item in a flattened menu (their own
  pages re-read where they answered); one bar taken down (its happy hour was the New Jersey branch's); the price index
  no longer counts a listing without a price as a price cut.

## 2026-12-24 (owner: daily magazine)

- Launched /magazine: article pages with an "In short" box, contents, FAQ, sources and photo credits (Article, FAQPage,
  BreadcrumbList, ImageObject data), a front page, an RSS feed; in the sitemap, Google focus, menu, footer, llms.txt.
- First five articles, one a day: Times Square ball drop (Dec 24), Coney Island Polar Bear Plunge (Dec 25), Winter
  Jazzfest 2027 (Dec 26), NYC Restaurant Week winter 2027 (Dec 27), NYC Broadway Week 2027 (Dec 28). Facts from the
  organizers' pages (Times Square Alliance, Polar Bear Club and its registration page, Winter Jazzfest, NYC Tourism).
- Daily run scheduled at 7:12 New York time (.claude/skills/nyc-magazine/SKILL.md), keeping 3 to 7 days queued.
- Measure on Jan 11 and Jan 25: magazine landings by source (Google, Bing, Discover, ChatGPT), impressions for the
  focus searches, and clicks from articles to /parties and /happy-hours.

## 2026-12-21 (weekly run)

- Data (GA4 28 days to Dec 20): ~5,750 sessions (Dec 13: ~5,000). ChatGPT ~3,440 (60%), direct ~1,370, organic search
  ~940. Google organic ~810 of those, but ~800 sessions came from Boardman, OR (cloud servers, the Dec 14 to 18
  spike) and Search Console counts 5 clicks and 49 impressions in 28 days (the 28 days before: 17 and 141), so real
  Google visits stay near zero. Last 7 days ~1,975 sessions against ~1,350 the 7 days before; most of the jump is the
  same automated traffic. Ticket clicks ~1,230 from ~830 users (Dec 13: ~1,220), ~1,020 of them from ChatGPT.
- ChatGPT landings (28 days): single party pages ~1,680, New Year's Eve pages ~1,330, guides ~160, happy hours ~70.
- Bing (28 days): ~990 page impressions, 62 clicks; last 7 days ~850 impressions and 11 clicks (week before ~720,
  10). Pages at positions 4 to 6: the 18+ clubs guide (~120), the New Year's Eve hub (~100), drinking age (~85).
- Opportunities: (1) New Year's Eve, 10 days out: 125 nights and ~40% of ChatGPT's landings; (2) the months after
  it: January 169 nights (34 on MLK weekend), February 89 (20 on the Presidents' Day weekend, Valentine's Day on
  its Sunday); (3) Bing positions 4 to 6 on the 18+ clubs, New Year's Eve and drinking age pages.
- Shipped: "Things to do in NYC in February" (/blog/things-to-do-in-nyc-in-february, keyword "things to do in nyc in
  february"): the nights on sale, Presidents' Day weekend from the calendar, the rink season from its own site;
  linked from the January guide and the MLK weekend and Valentine's Day hubs; in Google's focus list. Live: 89 nights,
  20 on the long weekend. Fixed: the analytics pull timed out after sitemap.xml grew to ~1,240 URLs (the Bing
  per-page check now stops after 6 minutes).
- Parties run the same day: 37 new nights (30 published, 4 held, 3 rejected); 484 upcoming published.

## 2026-12-21 (owner: more pages in Google)

- Search Console coverage (Dec 21 export): 145 indexed, ~1,040 not indexed (655 crawled not indexed, 158 canonical
  alternates, 138 noindex, 57 discovered, 20 redirects, 15 not found). Indexed fell 791 -> 261 on Oct 24 and 228 ->
  145 after the Dec 3 cut of Google's sitemap to ~140 pages; impressions stayed at 2 to 4 a day before and after.
- Learned from HappyTLV (indexed widely): one sitemap with every page that passes its quality rules, real lastmod,
  ended pages kept or redirected (never 404), dense internal links. Its trust also comes from an old domain with
  links, which a new domain cannot copy.
- Shipped: Google again sees the per-type Google core next to the focus list (sitemap.xml 142 -> 1,238 URLs: ~600
  party pages, 422 bars, 94 happy-hour lists, 86 guides); the 4 URLs still 404 now 301; MLK weekend guide
  (/blog/mlk-weekend-nyc, 33 nights live); the New Year's Eve hub links to the New Year's Day and January guides.
- Measure on Jan 4 and Jan 18: indexed count, impressions a day, crawled-not-indexed count. If impressions fall,
  go back to the focus list (lib/sitemap.ts googleRows).

## 2026-12-14 (weekly run)

- Data (GA4 28 days to Dec 13): ~5,000 sessions (Dec 6: ~4,820). ChatGPT ~3,580 (72%), direct ~1,140, organic search
  ~190 (Google ~84, Bing ~52, DuckDuckGo ~29). Last 7 days ~1,350 sessions against ~1,210 the 7 days before (+12%):
  ChatGPT flat (~830 vs ~850), direct ~400 vs ~305, organic ~104 vs ~30. Of Google's ~84 landings ~44 had no
  engagement at all (likely automated), so real Google visits are ~25 in 28 days. Ticket clicks ~1,220 from ~830
  users (Dec 6: ~1,190 from ~810).
- New Year's Eve grew to a third of ChatGPT: ~1,180 of ~3,600 landings went to NYE pages (Dec 6: ~27%).
- Google (Search Console, 28 days to Dec 12): 59 impressions, 7 clicks (28 days before: ~7,310 and 106), 0 to 5
  impressions a day. Index sample Dec 12: 5 of 75 indexed. http://www.yaynyc.com now redirects (owner turned on
  Always Use HTTPS, Dec 13; checked). Bing, 7 days to Dec 12: ~720 impressions, 10 clicks (week before ~780, 16).
- Opportunities: (1) New Year's Eve, 17 days out: 122 nights listed and a third of ChatGPT's landings; (2) January:
  165 nights already on sale, 30 from Fri Jan 15 to Mon Jan 18 (19 Sat to Mon), 21 on New Year's Day, and Google is asked for January plans in
  December; (3) Google: the pages that ranked at positions 8 to 12 before the drop (the Penn Station/MSG, cheap
  drinks, bar closing time and West Village bar crawl pages, ~800 impressions between them in 90 days) are the ones to
  win back once the site earns links.
- Shipped: "Things to do in NYC in January" (/blog/things-to-do-in-nyc-in-january, keyword "things to do in nyc in
  january"), the December method: January nights on sale (section from 20), MLK weekend nights, the rink whose season
  covers January and the 4 holiday shows that end in January (dates from each official site). Up all year for the
  next January; in Google's focus list; linked from the December guide. Live Dec 14: 164 January nights, 19 on MLK weekend.
- Parties run the same day: 42 new nights added (34 published, 6 held, 2 rejected); 519 upcoming published.
- Inventory (published, next 60 days): 482 nights; Dec 15-30 151, New Year's Eve 122, Dec 24-27 42, New Year's Day
  21, January 165, Jan 15 to 18 30.

## 2026-12-12 (Google check, owner: no manual action)

- Data (Search Console, 28 days to Dec 10): 61 impressions, 7 clicks (the 28 days before: ~8,435 and 122); 0 to 5
  impressions a day. Index check: 5 of 75 sampled pages indexed, the rest "crawled, not indexed" or unknown;
  sitemap.xml read Dec 11, home crawled Dec 5. Technical side clean (http redirects to https, canonicals right),
  except http://www.yaynyc.com, which answers Cloudflare error 522 (fix in Cloudflare: Always Use HTTPS).
- Reading unchanged: Google needs trust and links, not more pages. Concerts section not built (owner: Google only).
- Shipped: 10 neighborhood pitches from the Happy Hour Index to hyperlocal outlets (addresses read on each outlet's
  own site), as Gmail drafts for the owner to send. Earlier outreach: ~20 promoter emails (Nov 10-11), ~10 press
  pitches (Dec 4); one editorial "shared with the team" reply, no known link yet.
- Next: a New Year's Eve price wrap-up on Jan 1 (final numbers from the daily watch) pitched Jan 1-2.

## 2026-12-07 (weekly run)

- Data (GA4 28 days to Dec 6): ~4,820 sessions (Nov 30: ~4,590). ChatGPT ~3,640 (76%), direct ~990, organic search
  ~100 (Bing ~42, Google ~20, DuckDuckGo ~19). The last 7 days ran ~1,210 sessions against ~1,300 the 7 days before
  (that week held Thanksgiving Saturday, ~300). Ticket clicks ~1,190 from ~810 users (Nov 30: ~1,060 from ~770):
  ~680 from single party pages, ~65 from date pages, ~60 from the New Year's Eve hub and slices, ~55 from lists.
- New Year's Eve is now the biggest cluster: of ChatGPT's ~3,640 landings, ~570 went to single Dec 31 party pages,
  ~310 to the NYE hub and slices and ~95 to the Dec 31 date page (~27% in all); ~370 ticket clicks (~31%) came from
  NYE pages.
- Google (Search Console, 28 days to Dec 5): 66 impressions, 9 clicks (the 28 days before: ~8,440 and 119); index
  sample Dec 1: 11 of 110 indexed (Nov 24: 16), the 12 sampled attraction pages still unknown to Google. Bing: 867 ->
  1,154 pages indexed; 782 impressions and 16 clicks in the last 7 days against 545 and 11 the week before.
- Opportunities: (1) New Year's Eve, 24 days out, 102 nights listed and a quarter of the landings; (2) the days around
  it: 19 nights on New Year's Day and 30 on Dec 24-27; (3) Bing grows ~40% a week in impressions while Google waits
  for links.
- Shipped: "What's open on New Year's Day in NYC" (/blog/whats-open-on-new-years-day-nyc, keyword "what's open on new
  year's day in nyc"), same method as the Christmas page: 8 attractions whose own hours say they close on Jan 1, 2
  that close early on New Year's Eve, 4 holiday sights in season, and the 39 nights from Jan 1 to Jan 3; in Google's
  focus list. Live on Dec 7.
- Inventory (published, next 60 days): 430 nights; December 302, New Year's Eve 102, New Year's Day 19, Dec 24-27 30.
  The Dec 7 parties run added 64 new nights.
- Watch: landings on the New Year's Day page, NYE landings in the last three weeks, Bing clicks, Google crawl.

## 2026-12-03/04 (Google plan, owner approved)

- Google focus cut: the Google sitemap went from 502 to 154 pages (pages with Search Console impressions in the rolling
  window, the Oct 29 list, hubs, data pages, holiday lists and the 15 best-known attractions). Reason: 72% of the 502
  had no visit in 28 days and Google indexed 16 of 110 sampled. The rest stay up for Bing and ChatGPT.
- NYE Price Index: the daily price watch now shows (snapshots matched by slug). As of Dec 3, the same 71 nights went
  from a median of $75 (Nov 10) to $90 (+19%); a day by day chart and a table of the biggest increases were added.
- Press: 7 new pitches (local news, Brooklyn, dance music) and 5 follow-ups in the November threads, all built on the
  index. Watch for replies and links.
- Evergreen: St. Patrick's Day 2027 guide; all-year "what's open on Thanksgiving/Christmas" guides.
- Discover: the owner saw a Discover report open in Search Console (Dec 4). Shipped: max-image-preview:large on every
  indexable page, guides share their cover photo, and a guides RSS feed (/blog/rss.xml) for Discover's Follow.
- Dec 5: a 1200x675 share image of its own for the important pages (about 100: the two price indexes with their
  live numbers, the holiday party hubs, the hubs and every guide), drawn at build time from each page's own data.
- Watch next: Discover impressions, indexed count of the 154, any inbound link from the pitches.

## 2026-11-30 (weekly run)

- Data (GA4 28 days to Nov 29): ~4,590 sessions (Nov 23: ~6,780; the Halloween peak has left the window). ChatGPT
  ~3,510 (76%), direct ~910, organic search ~74 (Bing ~32, Google ~19). The last 7 days ran ~1,300 sessions against
  ~1,150 the 7 days before (+13%), with ~300 on Sat Nov 28. Ticket clicks ~1,060 from ~770 users; ~620 of them from
  single party pages (about one ticket click per three ChatGPT landings there), ~70 from date pages.
- ChatGPT landings: single party pages ~1,790, date pages ~540 (Nov 10: ~255, Nov 16: ~390; Dec 31 alone ~85), party
  lists ~340, New Year's Eve hub and slices ~175 plus the NYE guide ~30, Thanksgiving lists ~130.
- Google (Search Console, 28 days to Nov 28): 66 impressions, 13 clicks; index sample Nov 24: 16 of 110 indexed
  (Nov 9: 11 of 115), all 12 sampled attraction pages still unknown to Google. Bing: 566 -> 867 pages indexed in a
  week, 36 to 127 impressions a day, 0 to 3 clicks a day.
- Opportunities: (1) pages for one specific night (a party or a date) take two thirds of ChatGPT's landings and
  convert best; (2) New Year's Eve: 99 nights and the fastest-growing cluster, one month out; (3) Bing's index
  grows by ~300 pages a week while its clicks stay near zero.
- Found and fixed: every site build failed from Nov 29 13:00 UTC to Nov 30 (about 30 hours with no rebuild): the
  "what's open on Thanksgiving" guide left the site after the holiday while two posts link to it. Both "what's
  open" guides now stay up all year, and a link to a guide that is not built is dropped instead of failing the build.
  Also: the DICE refresh no longer takes re-checked rescheduled nights off the site every day (11 nights, 3 of them
  New Year's Eve).
- Shipped: New Year's Eve hotel parties (17 nights) and New Year's Eve parties with dinner (8 nights), as holiday
  slices open to Bing and ChatGPT (each existing NYE slice brought 13 to 26 landings in 28 days).
- Inventory (published, next 60 days): 414 nights; December 347, New Year's Eve 99, New Year's Day 16, Dec 24-27: 25.
- Watch: the first landings on the two new NYE lists, date-page landings for Dec 31, Bing clicks, Google crawl of the
  attraction pages.

## 2026-11-26 (full UX and SEO pass)

- Method: two audits of a full build with live data (3,435 pages): every page type at 390px and 1280px, and a
  technical SEO crawl of the built HTML (titles, canonicals, markup, link graph, performance).
- Already sound (left alone): 0 duplicate or missing titles and descriptions, self-referencing canonicals everywhere,
  both sitemaps exact, 0 broken internal links, lab LCP 0.5 to 0.75 s and CLS 0.
- UX, measured on a phone: the first card or main button sat far below the first screen on most page types. After:
  neighborhood happy hour lists ~5,600px -> ~520px, New Year's Eve list 2,282 -> 547, date pages 1,267 -> 525, the
  ticket button on a party page ~770 (below the fold on ~70% of pages) -> ~600 with the sticky bar from the start.
  Cards keep the price and ticket button after "Show more"; attractions use the two-column grid; the guides index
  is grouped; /parties/tonight, /parties and the home page lead with the parties (owner request).
- SEO and answers: event markup dates were UTC (439 of 497 nights carried the next day's date, every New Year's Eve
  night said Jan 1), now New York time with offset; 20 nights had an end before their start (their pages left the
  site before doors); "This night is over" sat hidden in the HTML of every upcoming night; price 0 in markup for
  nights with no listed price; guides named 26 attractions and linked none (allowlist); attraction pages had 2
  internal links each and no hours or admission in the title; /happy-hours/now had no list in its HTML and
  robots.txt blocked the data the lists render from. All fixed in this pass.
- Also fixed on the way: a blog link to an ended night failed every build on Nov 26 (the 4-hourly rebuild too).
- Open, for the owner or a next pass: the Google focus list is 72% pages with 0 views in 28 days (278 bars shown
  once); 11 Halloween slice pages that held ~26% of recent Google impressions are noindex until next season; ended
  party redirects reach Cloudflare's static limit around Feb-Mar 2027; near-page titles cut mid-phrase (need Search
  Console positions first); Organization markup has no profiles to point to.

## 2026-11-23 (weekly run)

- Data (GA4 28 days to Nov 22): ~6,780 sessions (Nov 16: ~6,940, as the Halloween peak leaves the window);
  ChatGPT ~5,350 (79%), direct ~1,210, organic search ~66 (Google ~27, Bing ~23). Daily sessions ~110 to 145 on
  Nov 9-12, ~120 to 175 on Nov 16-20, ~270 on Sat Nov 21. Ticket clicks ~1,980 from ~1,330 users.
  ChatGPT landings: party pages and lists ~3,420, Halloween ~1,190 (still), New Year's Eve list ~140 plus the NYE
  guide ~30, Thanksgiving lists ~65, club pages ~95, December and Christmas guides ~20.
- Google (Search Console, 28 days to Nov 21): 141 impressions and 17 clicks (the 28 days before: ~8,330 and 108);
  0 to 4 impressions a day, no recovery yet. Bing: 335 -> 566 pages indexed (Nov 15 to Nov 22), 15 to 105
  impressions a day, 0 to 3 clicks a day, crawl about 780 pages a day.
- Opportunities: (1) holiday intent drives ChatGPT landings (Halloween still ~1,190 three weeks on); Christmas is
  the next holiday and had no "what's open" answer; (2) Bing is indexing fast (+231 pages in a week): every list
  and date page it sees needs real nights; (3) Google still needs links, not pages.
- Inventory (published, next 60 days): 474 nights; New Year's Eve 98; Dec 24-26: 19; Thanksgiving week 99.
- Shipped: "What's open on Christmas in NYC" (/blog/whats-open-on-christmas-nyc, keyword "what's open on christmas
  in nyc"): 20 attractions whose official hours say they close on Christmas Day, 2 that close early on Christmas
  Eve, 5 holiday sights with 2026 dates that include it, 21 parties Dec 24 to 27; in Google's focus list.
- Watch: Bing index and clicks, ChatGPT landings on the Christmas and New Year's Eve pages, any Google crawl.

## 2026-11-16 (weekly run)

- Data (GA4 28 days to Nov 15): ~6,940 sessions (Nov 9: ~5,900; Nov 10: ~6,040); ChatGPT ~5,370 (77%), direct ~1,260,
  Google organic ~130. Daily sessions ~220 on Nov 13-14 against ~100-155 in early November. Ticket clicks ~2,050
  (Nov 10: ~1,830). ChatGPT landings: party pages ~2,370 (Nov 10: ~1,780), Halloween ~1,210, party lists ~840,
  date pages ~390 (Nov 10: ~255; Dec 31 already ~48), guides ~210, /parties/tonight ~150.
- Google (Search Console, 28 days to Nov 14): still 0 to 4 impressions a day since Oct 25; the focus list (Nov 14)
  has not been crawled yet. Bing: 189 -> 272 pages indexed (Nov 9 to Nov 14), 15 to 34 impressions a day Nov 12-14.
- Opportunities: (1) ChatGPT party-page landings grow with inventory (553 -> 564 published upcoming); (2) holiday
  intent: date pages and the New Year's Eve pages rise before the holidays, Thanksgiving week has 85 nights;
  (3) the two Thanksgiving blog posts written in October still quote their October counts (40 and 7 nights).
- Shipped: "What's open on Thanksgiving in NYC" (/blog/whats-open-on-thanksgiving-nyc, keyword "what's open on
  thanksgiving in nyc"): 19 attractions whose official hours say they close that day, 6 holiday sights in season that
  weekend (closures and select-date runs flagged), 85 parties Nov 25 to 29; in Google's focus list.
- Watch: Google crawl of the focus list, Bing index, ChatGPT landings on the Thanksgiving and New Year's Eve pages.

## 2026-11-15 (inventory push)

- Parties: 112 new nights published Dec 2026 to Mar 2027 (Eventbrite 67, venue calendars and DICE 38, DICE wide scan 7);
  553 upcoming published (311 in the next 30 days, 92 New Year's Eve). DICE discovery can now scan 16 weeks of
  browse pages by hand (inputs horizon_days, browse_weeks, browse_dows).
- Copy: "about" opens with who, what, where and when in one sentence; 4-5 pre-purchase FAQs. Snippet fix: a sentence
  no longer ends at an initial ("J. Worra"); titles drop listing asterisks.
- Attractions: 129 live (27 added by demand, Wikipedia pageviews as the proxy; Google Trends refuses automated
  reads), including the 2026 holiday season; 18 new photos.
- Note: a manual run of deploy-site.yml only builds and checks. The live site is built by Cloudflare on every push
  and by the scheduled rebuild hook every 4 hours.

## 2026-11-14 (Google focus)

- Data (Search Console, 28 days to Nov 12): ~1,000 Google impressions a day from Oct 16 to Oct 24 (122 clicks,
  position ~10), then ~3 a day from Oct 25 on, with no site change that day. Index sample (Nov 9): 11 of 115 pages
  indexed, most last crawled Oct 15-20; sitemap.xml last read Oct 23. Bing: 1 -> 189 pages indexed (Oct 18 to Nov 9),
  impressions peaked at ~530 a day around Halloween. GA4 28 days: ~6,340 sessions, AI assistants ~4,900, organic ~140.
- Reading: Google tested the new domain for ten days and then judged it on its average page (~1,150 mostly templated
  pages, no links in). The limit is trust and links, not page count.
- Shipped: Google focus (lib/googleFocus.ts). Google alone is shown every page it has already shown (kept), the hubs
  and data pages, the holiday lists, the attraction hub and categories and 40 best-known attractions; every other
  page gets "googlebot: noindex, follow" and leaves sitemap.xml. Bing, IndexNow and ChatGPT search keep every
  indexable page (sitemap-full.xml). Also: 48 attractions added (99 -> 102 live with the Cloisters, the Morgan and
  Carnegie Hall), 55 new party nights.
- Owner to do: check Manual actions in Search Console; request indexing for the key pages; resubmit sitemap.xml.
- Watch: Google crawl dates and the index sample (index-check), impressions per day, inbound links.

## 2026-11-10 (full SEO and AEO audit)

- Data (28 days to Nov 9): ~6,040 sessions; AI assistants ~77% (ChatGPT ~4,800), direct ~19%, Google ~2%.
  ChatGPT lands on single party pages (~1,780 sessions on ~310 pages; ~1,420 of the ~1,830 ticket clicks),
  Halloween pages (~1,720), party lists (~670 on ~75 pages) and date pages (~255 on 14 pages, about 18 a page).
  Google: 1 to 6 impressions a day since Oct 25; Bing: ~59 pages indexed; 0 inbound links on both.
- Main finding: the index rules written for Google's pruning also said "noindex" to every other engine. Of 2,932
  built pages, 141 written-up party nights (most of New Year's Eve), 197 club pages, 374 party lists and 19 date
  pages were closed to ChatGPT search and Bing, the engines that bring the traffic.
- Shipped: two audiences. Every written-up night, every club with a night coming up, every list and date page with
  3+ nights is indexable; Google alone keeps its narrow core. sitemap-full 1,263 -> 1,543 pages (Google's ~1,130,
  unchanged). Date pages for every night in the next 60 days with 3+ parties, with "the night at a glance".
  New lists: genre x this weekend / tonight, 18+. The Halloween hub is a season-in-numbers page after the season
  (was "0 parties", noindex). Party titles: no repeated venue, New Year's Eve named where the listing title is only
  the venue, long titles fit 60 characters. Event image and og:image from the venue's own photo.
- Fixed on the way: "tickets from $0" on lists and date pages; happy hours offered on a date page run on that weekday;
  two cruises by one promoter shared a title.
- Watch next week: Bing indexed count, ChatGPT landings on date pages and NYE party pages, sitemap-full coverage.

## 2026-11-09

- Data (28 days to Nov 8): ~5,900 sessions; AI assistants (ChatGPT) ~77%, direct ~19%, Google organic ~2%. ChatGPT
  landings: holiday pages ~2,450, single party pages ~1,700, happy-hour pages ~100. ChatGPT sessions peaked at ~790
  a day on Halloween and run ~110 to 160 a day since. Google impressions still 1 to 6 a day since Oct 25; Bing indexes
  ~59 pages; 0 inbound links on both.
- Shipped: NYC New Year's Eve Price Index (/nyc-nye-price-index, CSV) with a daily price watch (party_price_snapshots,
  pg_cron yay-price-snapshot, from Nov 9); /press (citable numbers); "Listed on YaY NYC" badge (/listed, linked from
  every party page); NYE slices under-100 and times-square; DICE discovery now scans DICE's NYC listings by date and
  reads Eventbrite/Joonbug prices.
- Inventory: NYE published 34 -> 64, Thanksgiving Eve 11 -> 17, plus December holiday nights; 29 duplicate rows rejected.
- Outreach prepared (sent by the owner): four press pitches as Gmail drafts; a promoter list with badge links.
- Not changed on purpose: the Google sitemap (pruned Oct 31 and Nov 6). Google's limit is trust (no links), not page
  count; re-check in two weeks with the links from press and promoters.
- Watch next week: NYE nights and price changes, press replies and any inbound links, ChatGPT landings on NYE pages.
- Weekly run (same data): 3 biggest openings: (1) holiday pages, ~2,450 of ChatGPT's landings in 28 days, NYE next;
  (2) bar pages at Google positions 5 to 12 with a 0.5% click rate (305 pages, 3,339 impressions, 17 clicks in 90 days);
  (3) ticket clicks, ~1,830 from ~1,200 users in 28 days. Shipped for (2): bar titles lead with the cheapest drink and
  the hours read on the bar's own site (405 bars); the one bar page in Google's top 3 keeps its title.

## 2026-11-04 (baseline)

- Google: impressions rose from 0 to about 1,100 a day between Oct 15 and Oct 24, then fell to 5 to 30 a day
  from Oct 25 and stayed there. Not technical: URL Inspection shows fetch successful, robots and indexing
  allowed; 10 of 100 sampled pages indexed, most "crawled, currently not indexed". Read as a quality
  demotion of a new domain that launched ~2,000 templated pages; weak pages were noindexed (Nov 1-2).
  Recovery needs original pages, inbound links (none yet) and time.
- GA4, 28 days: ~5,200 sessions; ChatGPT ~77% of sessions, direct ~18%, Google organic ~2%.
  ChatGPT lands on single party pages (~1,700) and holiday pages (~1,400); blog pages ~150.
  Ticket clicks ~1,700 from ~1,080 users. Peak hours 7 to 11 pm, Friday and Saturday.
- Bing: ~50 pages indexed, 0 inbound links; the daily 100-URL submission resent the same 100 pages
  (fixed Nov 4: hubs daily, the rest rotating).
- Shipped this week: afrobeats, reggaeton and EDM club guides; weeknight and neighborhood nightlife guides;
  venue pages with stats, past nights and house rules; 50+ new party nights incl. NYE and Thanksgiving Eve.
- Watch next week: Google impressions trend, Bing indexed count, ChatGPT sessions vs the Halloween peak,
  NYE and Thanksgiving pages' landings.
