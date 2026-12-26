create or replace function public.bar_fix_offers(p_slug text, p_pairs text, p_today boolean, p_text text, p_reason text)
returns text language plpgsql security definer set search_path to 'public' as $f$
-- Corrects the item and price pairs of a bar's happy hour from the bar's own quoted text.
-- p_pairs: 'Item~5~d;Item~7~f' (d drink, f food). p_today: the bar's page was re-read today (only then the check date moves).
declare old jsonb; v jsonb; offers jsonb; dr text; fo text;
begin
  select facts->'happy_hour' into old from h_nyc_happy_hour where slug = p_slug and status = 'live';
  if not found then return 'unknown or not live'; end if;
  with p as (select split_part(x,'~',1) item, split_part(x,'~',2)::numeric n, split_part(x,'~',3) k, o from unnest(string_to_array(p_pairs,';')) with ordinality u(x,o))
  select jsonb_agg(jsonb_build_object('item', trim(item), 'price', '$'||trim_scale(n), 'kind', 'fixed') order by o),
    min(n) filter (where k='d')||'', min(n) filter (where k='f')||'' into offers, dr, fo from p;
  if offers is null then return 'no pairs'; end if;
  -- discounts that are not plain prices stay as they were
  offers := offers || coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(old->'value'->'offers','[]')) x where x->>'kind' in ('amount_off','percent','free')), '[]');
  with p as (select split_part(x,'~',2)::numeric n, split_part(x,'~',3) k from unnest(string_to_array(p_pairs,';')) x)
  select (select case when min(n)=max(n) then '$'||trim_scale(min(n)) else '$'||trim_scale(min(n))||'–$'||trim_scale(max(n)) end from p where k='d'),
         (select case when min(n)=max(n) then '$'||trim_scale(min(n)) else '$'||trim_scale(min(n))||'–$'||trim_scale(max(n)) end from p where k='f') into dr, fo;
  v := (old->'value') || jsonb_build_object('offers', offers, 'drinks_discount', dr, 'food_discount', fo, 'has_food', coalesce((old->'value'->>'has_food')::boolean,false) or fo is not null);
  if p_text is not null then v := v || jsonb_build_object('deal_text', p_text); end if;
  update h_nyc_happy_hour set facts = jsonb_set(facts, '{happy_hour}', old || jsonb_build_object('value', v)
     || case when p_today then jsonb_build_object('verified_at', now(), 'recheck', null, 'confirmed', null) else '{}'::jsonb end) where slug = p_slug;
  insert into bar_fix_log(slug, field, old, new, source, reason) values (p_slug, 'happy_hour', old->'value', v, old->>'source_url', p_reason);
  return 'fixed';
end $f$;
revoke all on function public.bar_fix_offers(text,text,boolean,text,text) from public, anon, authenticated;
