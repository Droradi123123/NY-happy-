-- The site reads parties from site_parties, which has no event id (only the slug), while site_price_snapshots is
-- keyed by event_id. The NYE price index matched the two on the id, found nothing, and so never showed its daily
-- price watch (found Dec 3, 2026). The view gains the night's slug as its last column; nothing else changes
-- (same rows, same filter, same grants). (Applied 2026-12-03 through the Supabase connection.)
create or replace view public.site_price_snapshots as
 select s.event_id,
    s.day,
    s.price_from,
    s.price_status,
    s.event_status,
    e.slug
   from party_price_snapshots s
     join party_events e on e.id = s.event_id
  where e.publish_status = 'published'::text and e.night_date >= (now() at time zone 'America/New_York'::text)::date and e.night_date <= ((now() at time zone 'America/New_York'::text)::date + 90);
