-- Magazine quizzes: one row per finished game (score, time and right answers, or the house), nothing about the player.
create table public.quiz_plays (
  id bigint generated always as identity primary key,
  quiz text not null, score smallint, ms int, mask int, house text,
  created_at timestamptz not null default now());
alter table public.quiz_plays enable row level security;
revoke all on public.quiz_plays from anon, authenticated;
create index quiz_plays_created on public.quiz_plays (created_at);
comment on table public.quiz_plays is 'Finished games of the magazine quizzes: score, time, right answers or house. Nothing about the player. Written only by quiz_submit and house_submit.';

create function public.quiz_submit(p_quiz text, p_ms int, p_mask int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s int; n int; worse int; rates jsonb;
begin
  if p_quiz is distinct from 'harry-potter' or p_mask is null or p_mask not between 0 and 32767
     or p_ms is null or p_ms not between 3000 and 600000 then raise exception 'bad result'; end if;
  s := length(replace(p_mask::bit(15)::text, '0', ''));
  select count(*), count(*) filter (where score < s or (score = s and ms > p_ms)) into n, worse
    from public.quiz_plays where quiz = p_quiz;
  if n >= 50 then
    select jsonb_agg(r order by k) into rates from (
      select k, round(100.0 * count(*) filter (where (p.mask >> k) & 1 = 1) / count(*))::int r
      from public.quiz_plays p, generate_series(0, 14) k where p.quiz = p_quiz group by k) t;
  end if;
  if (select count(*) from public.quiz_plays where created_at > now() - interval '1 minute') < 600 then
    insert into public.quiz_plays (quiz, score, ms, mask) values (p_quiz, s, p_ms, p_mask); end if;
  return jsonb_build_object('n', n, 'better', case when n >= 50 then round(100.0 * worse / n)::int end, 'rates', rates);
end $$;

create function public.house_submit(p_quiz text, p_house text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n int; shares jsonb;
begin
  if p_quiz is distinct from 'sorting-hat' or p_house is null or p_house not in ('g','s','r','h')
    then raise exception 'bad result'; end if;
  if (select count(*) from public.quiz_plays where created_at > now() - interval '1 minute') < 600 then
    insert into public.quiz_plays (quiz, house) values (p_quiz, p_house); end if;
  select count(*) into n from public.quiz_plays where quiz = p_quiz;
  if n >= 50 then select jsonb_object_agg(k, round(100.0 * (select count(*) from public.quiz_plays x
    where x.quiz = p_quiz and x.house = k) / n)) into shares from unnest(array['g','s','r','h']) k; end if;
  return jsonb_build_object('n', n, 'shares', shares);
end $$;

revoke execute on function public.quiz_submit(text, int, int), public.house_submit(text, text) from public;
grant execute on function public.quiz_submit(text, int, int), public.house_submit(text, text) to anon, authenticated;
