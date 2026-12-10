-- =====================================================================
-- FitTap: where gyms pay FitTap, and proof of payment for card orders.
--
-- - platform_setting: one row with FitTap's GCash and Maya account name and
--   number. Only the platform admin changes it; every signed-in owner reads
--   it to know where to send money.
-- - card_batch.payment_proof_path: a screenshot of the GCash/Maya receipt in
--   the private payment-proofs bucket. Paying a card order now needs GCash or
--   Maya, the reference number AND this picture.
-- =====================================================================

create table public.platform_setting (
  id           boolean primary key default true check (id),   -- a single row
  gcash_name   text not null default '',
  gcash_number text not null default '',
  maya_name    text not null default '',
  maya_number  text not null default '',
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.app_user (user_id) on delete set null
);
insert into public.platform_setting (id) values (true);

alter table public.platform_setting enable row level security;
create policy platform_setting_read on public.platform_setting for select to authenticated
  using (true);
revoke all on public.platform_setting from anon, authenticated;
grant select on public.platform_setting to authenticated;

-- Philippine mobile number: 11 digits starting with 09 (spaces allowed when
-- typed; saved without them). Empty = that wallet is not offered.
create or replace function public.admin_set_payment_details(
  p_gcash_name text, p_gcash_number text, p_maya_name text, p_maya_number text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin public.app_user;
  v_gcash text := regexp_replace(coalesce(p_gcash_number, ''), '\D', '', 'g');
  v_maya  text := regexp_replace(coalesce(p_maya_number, ''), '\D', '', 'g');
begin
  v_admin := public.require_admin();
  if (v_gcash <> '' and v_gcash !~ '^09\d{9}$') or (v_maya <> '' and v_maya !~ '^09\d{9}$') then
    raise exception 'bad_phone';
  end if;
  if (v_gcash <> '' and trim(coalesce(p_gcash_name, '')) = '')
     or (v_maya <> '' and trim(coalesce(p_maya_name, '')) = '') then
    raise exception 'name_required';
  end if;
  if v_gcash = '' and v_maya = '' then
    raise exception 'payment_details_required';
  end if;

  update public.platform_setting s
  set gcash_name = case when v_gcash = '' then '' else left(trim(p_gcash_name), 80) end,
      gcash_number = v_gcash,
      maya_name = case when v_maya = '' then '' else left(trim(p_maya_name), 80) end,
      maya_number = v_maya,
      updated_at = now(), updated_by = v_admin.user_id
  where s.id;
  perform public.log_admin('payment_details_changed', null,
    concat_ws(', ', case when v_gcash <> '' then 'GCash ' || v_gcash end,
                    case when v_maya <> '' then 'Maya ' || v_maya end));
end
$$;

-- ---------- Proof of payment ----------

alter table public.card_batch add column payment_proof_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 2097152, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "Payment proofs: read own gym" on storage.objects for select to authenticated
  using (
    bucket_id = 'payment-proofs'
    and ((storage.foldername(name))[1] = (select public.my_gym_id())::text
         or (select public.is_platform_admin()))
  );
create policy "Payment proofs: owner uploads" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and public.can_write_gym_files((storage.foldername(name))[1], array['owner'])
  );

-- Replaces owner_send_card_payment(uuid, text, text) from 20261210050000.
drop function public.owner_send_card_payment(uuid, text, text);

create or replace function public.owner_send_card_payment(
  p_batch_id uuid, p_method text, p_reference text, p_proof_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  public.app_user;
  v_batch public.card_batch;
  v_gym   public.gym;
  v_ref   text := nullif(trim(coalesce(p_reference, '')), '');
  v_proof text := nullif(trim(coalesce(p_proof_path, '')), '');
begin
  v_user := public.require_gym_writer(array['owner']);
  v_batch := public.owner_card_batch(v_user, p_batch_id);
  if v_batch.status <> 'quoted' then
    raise exception 'order_not_payable';
  end if;
  if p_method not in ('gcash', 'maya') then
    raise exception 'bad_method';
  end if;
  if v_ref is null then
    raise exception 'reference_required';
  end if;
  if v_proof is null then
    raise exception 'proof_required';
  end if;
  if v_proof not like v_user.gym_id::text || '/%' then
    raise exception 'bad_path';
  end if;
  select * into v_gym from public.gym g where g.gym_id = v_user.gym_id;

  update public.card_batch b
  set payment_method = p_method, payment_reference = left(v_ref, 80),
      payment_proof_path = v_proof, payment_sent_at = now()
  where b.batch_id = v_batch.batch_id;
  perform public.card_batch_step(v_batch, 'payment_sent', upper(p_method) || ' · ' || v_ref, v_user.user_id);
  perform public.log_gym(v_user.gym_id, v_user.user_id, 'card_payment_sent', public.peso_text(v_batch.price_centavos));
  perform public.notify_admins('card_order', v_gym.gym_name || ' paid for cards',
    public.peso_text(v_batch.price_centavos) || ' by ' || upper(p_method) || ', ref ' || v_ref
      || '. Check the receipt picture, then confirm the payment.',
    '/admin/card-orders');
end
$$;

revoke all on function
  public.admin_set_payment_details(text, text, text, text),
  public.owner_send_card_payment(uuid, text, text, text)
from public, anon, authenticated, service_role;

grant execute on function
  public.admin_set_payment_details(text, text, text, text),
  public.owner_send_card_payment(uuid, text, text, text)
to authenticated;
