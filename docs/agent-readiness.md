# Agent readiness: change ledger

Every change made so AI assistants (ChatGPT, Perplexity, Claude, Gemini) pick, read and cite yaynyc.com, with its
ship date, so before and after can be compared. Aggregates only (the repository is public).

How to measure:
- AI bot requests: Supabase table `ai_bot_hits` (view `ai_bot_daily`), written by `site/worker/index.js`.
  `ChatGPT-User`, `Claude-User`, `Perplexity-User` = a real person being answered from our page.
  `select day, bot, hits, paths, errors from ai_bot_daily order by day desc, hits desc;`
- AI referrals in GA4: `ga4.aiByLanding`, `ga4.aiByDate`, `ga4.aiTickets` in the encrypted analytics pull
  (`analytics-pull.yml`), sources chatgpt.com, perplexity.ai, gemini.google.com, claude.ai, copilot.

| Ship date | Change | URLs |
|---|---|---|
| 2026-12-18 | AI bot request logging starts (baseline) | worker, all URLs |
| 2026-12-18 | GA4 AI-referral segment by landing page, by day, ticket clicks | analytics pull |
| 2026-12-18 | NYE page: title "NYE 2027 Parties in NYC: {n} Nights from ${min}", answer line, comparison tables (borough, open bar, rooftop, boat, under $100), header button in December | /parties/new-years-eve, /parties |
| 2026-12-18 | NYE price index: per-night change no longer reads as a second median (+33% vs +0% contradiction) | /nyc-nye-price-index |
| 2026-12-18 | Answer-first line, meta description and dated H1 | /parties/tonight, /tomorrow, /this-weekend, /next-weekend, holiday pages and their slices |
| 2026-12-18 | Price filter URLs (3+ nights indexable) | /parties/{tonight,tomorrow,this-weekend}/{under-30,free} |
| 2026-12-18 | Happy hours on now: the worker removes bars not on at the minute from the HTML, rewrites the count | /happy-hours/now, /happy-hours/now/{neighborhood} |
| 2026-12-18 | Party pages: fees label, still available/sold out, age, doors vs start, "checked {time} ET" with ticket link | /parties/{slug} |
| 2026-12-18 | "Updated {date time} ET" on list pages | all list pages |
| 2026-12-18 | About: we sell no tickets, take no fees, no paid placements | /about |
| 2026-12-18 | robots.txt named Allow groups for AI agents | /robots.txt |
| 2026-12-18 | Homepage "For agents" line (moved to the page bottom 2026-12-19); short /llms.txt, full listings in /llms-full.txt | /, /llms.txt, /llms-full.txt |
| 2026-12-19 | Smør (East Village) corrected from the bar's own hours page: Tue to Sat 4 to 6pm, Sun and Mon all night; Carlsberg $5, house wine $9, cocktails $10; opening hours | /bars/sm-r-east-village |
| 2026-12-19 | Happy hour by weekday (Mon to Sun table), "Daily" only when all seven days match; holiday line (Dec 24, 25, 31, Jan 1) with "holiday hours not confirmed" unless the bar published them | /bars/{slug} |
| 2026-12-19 | "Source: {venue site / venue menu / Instagram} · checked {date time} ET" with the exact page; JSON-LD mainEntityOfPage with dateModified and isBasedOn (source URL) | /bars/{slug} |
| 2026-12-19 | Nightly re-check now compares the happy-hour times and days on the bar's page with ours (not only prices); a mismatch hides our times ("Times being re-checked") until a person verifies | db: bar_recheck_ingest, hh_hours_verdict; all bar cards, now pages |
| 2026-12-19 | One source of truth: written copy loses sentences with their own clock times, prices not in the record, or "daily" for a bar without seven days; the build fails when any card's times or deal differ from the bar page | /bars/{slug}, /happy-hours/{list}, verify-build |
| 2026-12-19 | Not re-checked in 14 days: "Not re-checked since {date}" on cards, bar pages and llms-full.txt (was 30 days on the bar page only) | all bar cards |
| 2026-12-19 | Party price: exact lowest ticket on sale with fee status, range when the seller lists one, sold-out nights show "Sold out (last listed $X)" and no buy-from price; tier names are not on DICE's public page, so none is shown | /parties/{slug} |
