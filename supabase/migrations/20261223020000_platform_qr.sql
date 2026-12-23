-- =====================================================================
-- FitTap: FitTap's own GCash/Maya QR codes (2026-12-23).
--
-- The platform admin uploads them in Admin > Settings, next to the GCash and
-- Maya numbers. Gym owners see them on "Pay now" (the access-ending banner).
-- Files live in the existing payment-qr bucket, in the folder "platform/":
-- only the admin uploads or deletes there; the admin and gym owners read.
-- Staff do not: paying FitTap is the owner's job.
-- =====================================================================

alter table public.platform_setting
  add column qr_gcash_path text check (qr_gcash_path is null or qr_gcash_path like 'platform/%'),
  add column qr_maya_path  text check (qr_maya_path is null or qr_maya_path like 'platform/%');

-- ---------- Storage rules for payment-qr/platform/ ----------

create policy "Payment QR: owners read FitTap's codes" on storage.objects for select to authenticated
  using (
    bucket_id = 'payment-qr'
    and (storage.foldername(name))[1] = 'platform'
    and ((select public.my_role()) = 'owner' or (select public.is_platform_admin()))
  );

create policy "Payment QR: admin uploads FitTap's codes" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'payment-qr'
    and (storage.foldername(name))[1] = 'platform'
    and (select public.is_platform_admin())
  );

create policy "Payment QR: admin deletes FitTap's codes" on storage.objects for delete to authenticated
  using (
    bucket_id = 'payment-qr'
    and (storage.foldername(name))[1] = 'platform'
    and (select public.is_platform_admin())
  );

-- ---------- Set or remove one code (admin only) ----------

-- Same rules as set_qr_code() for gyms: GCash or Maya, a path in the right
-- folder (null = remove), every change logged.
create or replace function public.admin_set_platform_qr(p_method text, p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin  public.app_user;
  v_row    public.platform_setting;
  v_before text;
  v_label  text;
begin
  v_admin := public.require_admin();
  if p_method is null or p_method not in ('gcash', 'maya') then
    raise exception 'bad_method';
  end if;
  if p_path is not null and p_path not like 'platform/%' then
    raise exception 'bad_path';
  end if;

  select * into v_row from public.platform_setting s where s.id for update;
  v_before := case p_method when 'gcash' then v_row.qr_gcash_path else v_row.qr_maya_path end;
  if v_before is not distinct from p_path then
    return;
  end if;

  update public.platform_setting s
  set qr_gcash_path = case when p_method = 'gcash' then p_path else s.qr_gcash_path end,
      qr_maya_path  = case when p_method = 'maya'  then p_path else s.qr_maya_path end,
      updated_at = now(), updated_by = v_admin.user_id
  where s.id;

  v_label := case p_method when 'gcash' then 'GCash' else 'Maya' end || ' QR code';
  perform public.log_admin('platform_qr_changed', null,
    v_label || case when p_path is null then ' removed' when v_before is null then ' added' else ' replaced' end);
end
$$;

-- ---------- The cleanup sweep keeps FitTap's codes ----------
-- Same as 20261214040000, plus platform_setting's two paths.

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
                        where g.qr_gcash_path = o.name or g.qr_maya_path = o.name)
        and not exists (select 1 from public.platform_setting s
                        where s.qr_gcash_path = o.name or s.qr_maya_path = o.name))
      or (o.bucket_id = 'card-designs'
        and not exists (select 1 from public.card_batch b where b.logo_path = o.name))
      or (o.bucket_id = 'payment-proofs'
        and not exists (select 1 from public.card_batch b where b.payment_proof_path = o.name))
      or (o.bucket_id = 'support-attachments'
        and not exists (select 1 from public.support_ticket t where o.name = any (t.attachment_paths))
        and not exists (select 1 from public.ticket_event e where o.name = any (e.attachment_paths))
        and not exists (select 1 from public.support_message m where o.name = any (m.attachment_paths)))
    )
  on conflict (bucket, path) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end
$$;

-- ---------- Access ----------

revoke all on function
  public.admin_set_platform_qr(text, text),
  public.queue_orphan_files()
from public, anon, authenticated, service_role;

grant execute on function public.admin_set_platform_qr(text, text) to authenticated;
