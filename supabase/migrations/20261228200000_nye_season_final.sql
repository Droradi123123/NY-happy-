-- The New Year's Eve season keeps its final numbers (Dec 28, 2026).
-- Once a night is over it leaves site_parties, and its price history left site_price_snapshots with it: a build dated
-- Jan 2 showed the NYE price index as "median $52 across 1 nights" and the NYE hub as "no parties listed", noindex.
-- site_nye_nights: every New Year's Eve night (Dec 30 to Jan 1) we published in the last 330 days, over or not, with
-- the last price read before it. Only fields the site already showed on the night's own page.
create or replace view public.site_nye_nights as
  select e.slug, e.title, e.starts_at, e.ends_at, e.doors_at, e.night_date, e.event_status, e.venue_id, e.room, e.borough, e.neighborhood,
    e.age_min, e.price_from, e.price_to, e.price_status, e.genres, e.themes, e.ticket_vendor, e.copy, e.last_checked
  from public.party_events e
  where e.publish_status in ('published', 'ended') and 'nye' = any (e.themes)
    and to_char(e.night_date, 'MM-DD') in ('12-30', '12-31', '01-01')
    and e.night_date >= (now() at time zone 'America/New_York')::date - 330;
revoke all on public.site_nye_nights from public, anon, authenticated;
grant select on public.site_nye_nights to anon, authenticated;

create or replace view public.site_price_snapshots as
  select s.event_id, s.day, s.price_from, s.price_status, s.event_status, e.slug
  from public.party_price_snapshots s join public.party_events e on e.id = s.event_id
  where (e.publish_status = 'published' and e.night_date >= (now() at time zone 'America/New_York')::date
         and e.night_date <= (now() at time zone 'America/New_York')::date + 90)
     or (e.publish_status in ('published', 'ended') and 'nye' = any (e.themes)
         and to_char(e.night_date, 'MM-DD') in ('12-30', '12-31', '01-01')
         and e.night_date >= (now() at time zone 'America/New_York')::date - 330);
