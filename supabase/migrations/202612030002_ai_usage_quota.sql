-- Explicit grants for Supabase authenticated users; RLS remains the row-level boundary.
grant select, insert, update, delete on public.quotations to authenticated;

create table if not exists public.ai_extraction_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_day date not null default (now() at time zone 'utc')::date,
  extraction_count integer not null default 0 check (extraction_count >= 0),
  primary key (user_id, usage_day)
);

alter table public.ai_extraction_usage enable row level security;

drop policy if exists "Users can read their own AI usage" on public.ai_extraction_usage;
create policy "Users can read their own AI usage"
  on public.ai_extraction_usage for select
  to authenticated using (auth.uid() = user_id);

grant select on public.ai_extraction_usage to authenticated;

create or replace function public.consume_ai_extraction(p_daily_limit integer default 15)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  next_count integer;
  current_day date := (now() at time zone 'utc')::date;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_daily_limit < 1 or p_daily_limit > 100 then
    raise exception 'Invalid extraction quota';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(current_user_id::text || ':ai:' || current_day::text, 0));

  insert into public.ai_extraction_usage (user_id, usage_day, extraction_count)
  values (current_user_id, current_day, 1)
  on conflict (user_id, usage_day)
  do update set extraction_count = least(public.ai_extraction_usage.extraction_count + 1, p_daily_limit + 1)
  returning extraction_count into next_count;

  return next_count <= p_daily_limit;
end;
$$;

revoke all on function public.consume_ai_extraction(integer) from public, anon;
grant execute on function public.consume_ai_extraction(integer) to authenticated;
