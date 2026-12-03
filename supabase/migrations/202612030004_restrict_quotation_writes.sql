-- Prevent clients from bypassing the checked save RPC with direct table inserts or updates.
alter function public.save_quotation_keep_latest_10(text, text, text, date, numeric, jsonb)
  security definer
  set search_path = '';

revoke insert, update on public.quotations from public, anon, authenticated;

drop policy if exists "Users can insert their own quotations" on public.quotations;
drop policy if exists "Users can update their own quotations" on public.quotations;

-- The SECURITY DEFINER function runs with the migration owner, but always sets user_id from auth.uid().
-- Select and delete remain available under per-user RLS policies.
