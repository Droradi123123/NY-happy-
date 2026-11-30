-- party_dice_ingest moved every night DICE marks "rescheduled" from published back to review on every read, also
-- when its current date had already been checked (party_reschedule_ok, 20261104130000). DICE keeps that status on
-- a listing for good, so each daily refresh took the same nights off the site until the next manual pass: 11
-- nights on Nov 30, 2026, three of them New Year's Eve. The ingest now leaves a rescheduled night published when
-- facts.reschedule_checked equals the night's date as just read; a night whose date moves again, or that was never
-- checked, still goes to review, and cancelled or postponed nights always do. Nothing else in the function changes:
-- the two lines are replaced in place, and the migration fails if either is not found.
-- (Applied 2026-11-30 through the Supabase connection.)
do $mig$
declare d text; n text;
  old_status constant text := $$publish_status = case when dstatus in ('cancelled','postponed','rescheduled') and publish_status in ('published','ready') then 'review' else publish_status end,$$;
  new_status constant text := $$publish_status = case when publish_status in ('published','ready') and (dstatus in ('cancelled','postponed')
          or (dstatus = 'rescheduled' and coalesce(facts->'reschedule_checked'->>'value', '') <> coalesce(party_night(start_ts), night_date)::text))
        then 'review' else publish_status end,$$;
  old_reason constant text := $$review_reason = case when dstatus in ('cancelled','postponed','rescheduled') then 'DICE status: ' || dstatus else review_reason end,$$;
  new_reason constant text := $$review_reason = case when dstatus in ('cancelled','postponed')
          or (dstatus = 'rescheduled' and coalesce(facts->'reschedule_checked'->>'value', '') <> coalesce(party_night(start_ts), night_date)::text)
        then 'DICE status: ' || dstatus else review_reason end,$$;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'party_dice_ingest';
  if d is null then raise exception 'party_dice_ingest not found'; end if;
  if position(old_status in d) = 0 or position(old_reason in d) = 0 then raise exception 'party_dice_ingest: the lines to replace were not found'; end if;
  n := replace(replace(d, old_status, new_status), old_reason, new_reason);
  execute n;
end $mig$;
