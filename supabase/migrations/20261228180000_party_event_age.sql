-- The age rule when only the listing's own text states it (DICE's age field empty). Never for a guess.
create or replace function public.party_event_age(p_id text, p_age int, p_src text, p_url text)
returns int language plpgsql security definer set search_path to 'public' as $$
begin
  if p_age not between 16 and 30 then raise exception 'age % out of range', p_age; end if;
  update party_events set age_min = p_age,
    facts = (facts - 'age_not_stated') || jsonb_build_object('age_stated_in_text', party_fact(to_jsonb(p_age), p_url, 'source_listed', p_src)),
    updated_at = now()
  where id = p_id and age_min is null;
  if not found then raise exception 'unknown event, or its age is already set: %', p_id; end if;
  return p_age;
end $$;
revoke all on function public.party_event_age(text,int,text,text) from public, anon, authenticated;
grant execute on function public.party_event_age(text,int,text,text) to service_role;
