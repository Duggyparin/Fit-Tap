-- =====================================================================
-- FitTap: delete picture files that are no longer used (Data Privacy Act).
--
-- Before: the daily anonymize job cleared a member's photo path but left the
-- photo FILE in storage, and replaced or abandoned pictures were never
-- removed.
--
-- Now:
-- 1. anonymize_member_row() puts the member's photo on a cleanup list.
-- 2. queue_orphan_files() (daily) also lists every picture that nothing
--    points to anymore (older than 1 day, so uploads in progress are safe):
--    photos of already-anonymized members, replaced QR codes, logos and
--    receipts from saves that failed.
-- 3. The storage-cleanup Edge Function deletes the listed files through the
--    Storage API (Supabase does not allow deleting storage files from SQL).
--    pg_cron calls it daily through pg_net.
--
-- One-time setup after pushing (see docs/go-live.md):
--   select vault.create_secret('https://<project-ref>.supabase.co', 'fittap_project_url');
--   npx supabase functions deploy storage-cleanup --no-verify-jwt
-- Until then the list just waits; nothing breaks.
-- =====================================================================

create extension if not exists pg_net;

create table public.storage_cleanup (
  cleanup_id bigint generated always as identity primary key,
  bucket     text not null,
  path       text not null,
  reason     text not null default '',
  attempts   integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  unique (bucket, path)
);
-- Server only: no policies, so the website can neither read nor change it.
alter table public.storage_cleanup enable row level security;
revoke all on public.storage_cleanup from anon, authenticated;

create or replace function public.queue_file_removal(p_bucket text, p_path text, p_reason text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.storage_cleanup (bucket, path, reason)
  select p_bucket, p_path, coalesce(p_reason, '')
  where nullif(trim(coalesce(p_path, '')), '') is not null
  on conflict (bucket, path) do nothing
$$;

-- Same as 20261126000000, plus: the photo file goes on the cleanup list.
create or replace function public.anonymize_member_row(p_member_id uuid, p_actor uuid, p_note text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym   uuid;
  v_num   integer;
  v_photo text;
begin
  select m.photo_url into v_photo
  from public.member m
  where m.member_id = p_member_id and m.anonymized_at is null;

  update public.member m
  set full_name = 'Former member #' || m.member_number,
      phone = null, email = null, photo_url = null,
      status = 'archived', anonymized_at = now()
  where m.member_id = p_member_id and m.anonymized_at is null
  returning m.gym_id, m.member_number into v_gym, v_num;
  if not found then
    return false;
  end if;

  perform public.queue_file_removal('member-photos', v_photo, 'member anonymized');

  update public.nfc_card c set status = 'disabled'
  where c.member_id = p_member_id and c.status = 'active';
  update public.link_request l set status = 'cancelled'
  where l.member_id = p_member_id and l.status = 'pending';

  perform public.log_gym(v_gym, p_actor, 'member_anonymized', 'Member #' || v_num || coalesce(p_note, ''));
  return true;
end
$$;

-- Lists pictures that nothing points to anymore. Returns how many were added.
create or replace function public.queue_orphan_files()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.storage_cleanup (bucket, path, reason)
  select o.bucket_id, o.name, 'not used'
  from storage.objects o
  where o.created_at < now() - interval '1 day'
    and (
      (o.bucket_id = 'member-photos'
        and not exists (select 1 from public.member m where m.photo_url = o.name))
      or (o.bucket_id = 'payment-qr'
        and not exists (select 1 from public.gym g
                        where g.qr_gcash_path = o.name or g.qr_maya_path = o.name))
      or (o.bucket_id = 'card-designs'
        and not exists (select 1 from public.card_batch b where b.logo_path = o.name))
      or (o.bucket_id = 'payment-proofs'
        and not exists (select 1 from public.card_batch b where b.payment_proof_path = o.name))
    )
  on conflict (bucket, path) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end
$$;

-- Daily: list the unused files, then ask the Edge Function to delete them.
-- Skips the call (with a notice) until the project URL is saved in Vault.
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
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := '{}'::jsonb
  );
end
$$;

revoke all on function
  public.queue_file_removal(text, text, text),
  public.queue_orphan_files(),
  public.run_storage_cleanup()
from public, anon, authenticated, service_role;

-- 19:00 UTC = 3:00 AM Manila, after the anonymize job (18:30 UTC).
select cron.schedule('fittap-storage-cleanup', '0 19 * * *',
                     $$select public.run_storage_cleanup()$$);
