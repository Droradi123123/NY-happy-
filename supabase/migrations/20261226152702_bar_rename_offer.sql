create or replace function public.bar_rename_offer(p_slug text, p_old text, p_new text, p_reason text)
returns text language plpgsql security definer set search_path to 'public' as $f$
-- Renames one item in a bar's happy hour when our own quote of the bar shows it covers something else. The check date does not move.
declare old jsonb; v jsonb;
begin
  select facts->'happy_hour' into old from h_nyc_happy_hour where slug = p_slug and status = 'live';
  if not found then return 'unknown or not live'; end if;
  select jsonb_set(old->'value','{offers}', jsonb_agg(case when lower(x->>'item') = lower(p_old) then x || jsonb_build_object('item', p_new) else x end order by o))
    into v from jsonb_array_elements(old->'value'->'offers') with ordinality t(x,o);
  if v is null or v = old->'value' then return 'no such item'; end if;
  update h_nyc_happy_hour set facts = jsonb_set(facts, '{happy_hour,value}', v) where slug = p_slug;
  insert into bar_fix_log(slug, field, old, new, source, reason) values (p_slug, 'happy_hour', old->'value', v, old->>'source_url', p_reason);
  return 'fixed';
end $f$;
revoke all on function public.bar_rename_offer(text,text,text,text) from public, anon, authenticated;
