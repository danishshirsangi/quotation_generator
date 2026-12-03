-- Grant only the table operations the browser application requires.
-- Inserts and updates are performed solely by validated SECURITY DEFINER RPCs.
revoke all privileges on table public.quotations from public, anon, authenticated;
grant select, delete on table public.quotations to authenticated;

revoke all privileges on table public.ai_extraction_usage from public, anon, authenticated;
grant select on table public.ai_extraction_usage to authenticated;
