-- Tighten AI quota enforcement, quotation approval validation, and RLS policy efficiency.

create or replace function public.consume_ai_extraction(p_daily_limit integer default 15)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  next_count integer;
  current_day date := (now() at time zone 'utc')::date;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_daily_limit is distinct from 15 then
    raise exception 'The daily extraction limit is fixed at 15';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(current_user_id::text || ':ai:' || current_day::text, 0));

  insert into public.ai_extraction_usage (user_id, usage_day, extraction_count)
  values (current_user_id, current_day, 1)
  on conflict (user_id, usage_day)
  do update set extraction_count = least(public.ai_extraction_usage.extraction_count + 1, 16)
  returning extraction_count into next_count;

  return next_count <= 15;
end;
$$;

revoke all on function public.consume_ai_extraction(integer) from public, anon;
grant execute on function public.consume_ai_extraction(integer) to authenticated;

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
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  saved_id uuid;
  items jsonb;
  item jsonb;
  item_count integer;
  plant_name text;
  qty numeric;
  item_rate numeric;
  item_amount numeric;
  transport numeric;
  expected_total numeric := 0;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_quotation_data is null
     or jsonb_typeof(p_quotation_data) <> 'object'
     or pg_column_size(p_quotation_data) > 1000000 then
    raise exception 'Invalid quotation payload';
  end if;

  items := p_quotation_data->'items';
  if items is null or jsonb_typeof(items) <> 'array' then
    raise exception 'Quotation must contain a plant items array';
  end if;

  item_count := jsonb_array_length(items);
  if item_count < 1 or item_count > 150 then
    raise exception 'Quotation must contain between 1 and 150 plant rows';
  end if;

  for item in select value from jsonb_array_elements(items)
  loop
    if jsonb_typeof(item) <> 'object' then
      raise exception 'Invalid plant row';
    end if;

    plant_name := nullif(btrim(item->>'plantName'), '');
    if plant_name is null or length(plant_name) > 200 then
      raise exception 'Every plant row must have a valid plant name';
    end if;

    qty := case
      when item->'quantity' is null or item->'quantity' = 'null'::jsonb then null
      else (item->>'quantity')::numeric
    end;
    item_rate := case
      when item->'rate' is null or item->'rate' = 'null'::jsonb then null
      else (item->>'rate')::numeric
    end;
    item_amount := case
      when item->'amount' is null or item->'amount' = 'null'::jsonb then null
      else (item->>'amount')::numeric
    end;

    if qty is null and item_rate is null and item_amount is null then
      null; -- A named but entirely unpriced plant is permitted.
    elsif qty is null or item_rate is null or item_amount is null then
      raise exception 'Complete quantity, rate, and amount for plant: %', plant_name;
    end if;

    if (qty is not null and qty < 0)
       or (item_rate is not null and item_rate < 0)
       or (item_amount is not null and item_amount < 0) then
      raise exception 'Negative values are not permitted for plant: %', plant_name;
    end if;

    if coalesce(item->>'approved', 'false') <> 'true' then
      raise exception 'Review and approve every plant row before saving: %', plant_name;
    end if;

    if qty is not null and item_rate is not null and item_amount is not null
       and abs((qty * item_rate) - item_amount) > 0.009
       and coalesce(item->>'discrepancyAcknowledged', 'false') <> 'true' then
      raise exception 'Resolve the handwritten amount discrepancy for plant: %', plant_name;
    end if;

    expected_total := expected_total + coalesce(item_amount, 0);
  end loop;

  transport := coalesce(nullif(p_quotation_data->>'transport', '')::numeric, 0);
  if transport < 0 then
    raise exception 'Transportation charges cannot be negative';
  end if;

  expected_total := round(expected_total + transport, 2);
  if p_total_amount is null or abs(round(p_total_amount, 2) - expected_total) > 0.009 then
    raise exception 'Quotation total does not match approved plant amounts and transportation';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(current_user_id::text, 0));

  insert into public.quotations (
    user_id, headline, project, customer_name, quotation_date, total_amount, quotation_data
  ) values (
    current_user_id,
    coalesce(p_headline, ''),
    coalesce(p_project, ''),
    coalesce(p_customer_name, ''),
    coalesce(p_quotation_date, current_date),
    expected_total,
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

revoke all on function public.save_quotation_keep_latest_10(text, text, text, date, numeric, jsonb) from public, anon;
grant execute on function public.save_quotation_keep_latest_10(text, text, text, date, numeric, jsonb) to authenticated;


drop policy if exists "Users can read their own quotations" on public.quotations;
create policy "Users can read their own quotations"
  on public.quotations for select
  to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own quotations" on public.quotations;
create policy "Users can delete their own quotations"
  on public.quotations for delete
  to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users can read their own AI usage" on public.ai_extraction_usage;
create policy "Users can read their own AI usage"
  on public.ai_extraction_usage for select
  to authenticated using ((select auth.uid()) = user_id);
