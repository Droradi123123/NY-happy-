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
