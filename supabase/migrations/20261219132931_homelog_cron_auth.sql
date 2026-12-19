create function public.homelog_cron_authorized(candidate text)
returns boolean language sql security definer stable set search_path='' as $$
 select exists(select 1 from vault.decrypted_secrets
               where name='homelog_cron' and decrypted_secret=candidate)
$$;
revoke all on function public.homelog_cron_authorized(text) from public, anon, authenticated;
grant execute on function public.homelog_cron_authorized(text) to service_role;
