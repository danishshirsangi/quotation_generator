create extension if not exists pgcrypto;

create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  headline text not null default '',
  project text not null default '',
  customer_name text not null default '',
  quotation_date date not null default current_date,
  total_amount numeric(14,2) not null default 0,
  quotation_data jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists quotations_user_created_idx
  on public.quotations(user_id, created_at desc);

alter table public.quotations enable row level security;

drop policy if exists "Users can read their own quotations" on public.quotations;
create policy "Users can read their own quotations"
  on public.quotations for select
  to authenticated using (auth.uid() = user_id);

drop policy if exists "Users can insert their own quotations" on public.quotations;
create policy "Users can insert their own quotations"
  on public.quotations for insert
  to authenticated with check (auth.uid() = user_id);

drop policy if exists "Users can update their own quotations" on public.quotations;
create policy "Users can update their own quotations"
  on public.quotations for update
  to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own quotations" on public.quotations;
create policy "Users can delete their own quotations"
  on public.quotations for delete
  to authenticated using (auth.uid() = user_id);

create or replace function public.save_quotation_keep_latest_10(
  p_headline text,
  p_project text,
  p_customer_name text,
  p_quotation_date date,
  p_total_amount numeric,
  p_quotation_data jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  saved_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  -- Serialize saves by user so simultaneous requests cannot exceed the retention limit.
  perform pg_advisory_xact_lock(hashtextextended(current_user_id::text, 0));

  insert into public.quotations (
    user_id, headline, project, customer_name, quotation_date, total_amount, quotation_data
  ) values (
    current_user_id,
    coalesce(p_headline, ''),
    coalesce(p_project, ''),
    coalesce(p_customer_name, ''),
    coalesce(p_quotation_date, current_date),
    coalesce(p_total_amount, 0),
    p_quotation_data
  )
  returning id into saved_id;

  delete from public.quotations q
  where q.user_id = current_user_id
    and q.id not in (
      select id
      from public.quotations
      where user_id = current_user_id
      order by created_at desc, id desc
      limit 10
    );

  return saved_id;
end;
$$;

revoke all on function public.save_quotation_keep_latest_10(text, text, text, date, numeric, jsonb) from public;
grant execute on function public.save_quotation_keep_latest_10(text, text, text, date, numeric, jsonb) to authenticated;
