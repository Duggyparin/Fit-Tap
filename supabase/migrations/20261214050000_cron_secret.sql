-- =====================================================================
-- FitTap: a shared secret for the Edge Functions that pg_cron calls
-- (send-email #39, storage-cleanup #30). They are deployed without JWT
-- checks because the timer has no login, so this secret proves that a call
-- comes from this database.
--
-- - The secret is random, made by the database, and lives only in Vault
--   (name: fittap_cron_secret). Nobody has to type, copy or see it.
-- - The timers send it in the header x-cron-secret. The functions ask
--   check_cron_secret() and answer 401 (doing nothing) unless it matches.
-- - To change it: delete from vault.secrets where name = 'fittap_cron_secret';
--   the next timer run makes a new one.
-- =====================================================================

-- The secret; made the first time (also after restoring into a new project,
-- because backups do not include Vault).
create or replace function public.cron_secret()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  select s.decrypted_secret into v_secret from vault.decrypted_secrets s where s.name = 'fittap_cron_secret';
  if v_secret is null then
    v_secret := encode(extensions.gen_random_bytes(32), 'hex');
    perform vault.create_secret(v_secret, 'fittap_cron_secret', 'FitTap: timers to Edge Functions');
  end if;
  return v_secret;
end
$$;

-- For the Edge Functions (service role only). Compares hashes, so the time
-- it takes says nothing about the secret.
create or replace function public.check_cron_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select extensions.digest(s.decrypted_secret, 'sha256') = extensions.digest(p_secret, 'sha256')
    from vault.decrypted_secrets s where s.name = 'fittap_cron_secret'), false)
$$;

-- Same as 20261214030000, plus the secret header.
create or replace function public.run_email_queue()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
begin
  if not exists (select 1 from public.email_outbox e where e.status = 'pending' and e.send_after <= now()) then
    return;
  end if;
  select s.decrypted_secret into v_url from vault.decrypted_secrets s where s.name = 'fittap_project_url';
  if v_url is null then
    return;
  end if;
  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/send-email',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', public.cron_secret()),
    body := '{}'::jsonb);
end
$$;

-- Same as 20261210070000, plus the secret header.
create or replace function public.run_storage_cleanup()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
begin
  perform public.queue_orphan_files();
  select s.decrypted_secret into v_url
  from vault.decrypted_secrets s where s.name = 'fittap_project_url';
  if v_url is null then
    raise notice 'storage cleanup: save the project URL in Vault as fittap_project_url (docs/go-live.md)';
    return;
  end if;
  if not exists (select 1 from public.storage_cleanup) then
    return;
  end if;
  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/storage-cleanup',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', public.cron_secret()),
    body := '{}'::jsonb
  );
end
$$;

revoke all on function
  public.cron_secret(),
  public.check_cron_secret(text),
  public.run_email_queue(),
  public.run_storage_cleanup()
from public, anon, authenticated, service_role;
grant execute on function public.check_cron_secret(text) to service_role;

-- Make the secret now, without printing it.
do $$ begin perform public.cron_secret(); end $$;
