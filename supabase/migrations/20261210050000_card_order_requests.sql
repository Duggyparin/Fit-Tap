-- =====================================================================
-- FitTap: card orders that the gym owner starts.
--
--   requested     the owner asked for cards (quantity, plain or printed,
--                 logo, notes)
--   quoted        the platform admin sent a price
--   payment_sent  the owner paid and typed the reference
--   paid          the admin confirmed the payment
--   printing / shipped
--   received      the owner (or admin) confirmed the box arrived; the admin
--                 then registers the cards' UIDs and they become stock
--   cancelled     before payment, by the owner or the admin
-- ('ordered' stays allowed for orders made before this change.)
-- Every step is kept in card_batch_event (the order's timeline) and sends a
-- notification to the other side.
-- =====================================================================

alter table public.card_batch drop constraint if exists card_batch_status_check;
alter table public.card_batch add constraint card_batch_status_check
  check (status in ('requested', 'quoted', 'payment_sent', 'paid', 'ordered',
                    'printing', 'shipped', 'received', 'cancelled'));

alter table public.card_batch
  add column kind              text not null default 'branded' check (kind in ('plain', 'branded')),
  add column notes             text not null default '',
  add column logo_path         text,              -- file in the card-designs bucket
  add column requested_by      uuid references public.app_user (user_id) on delete set null,
  add column quote_note        text not null default '',
  add column payment_method    text check (payment_method in ('cash', 'gcash', 'maya', 'other')),
  add column payment_reference text,
  add column payment_sent_at   timestamptz;

-- The order's timeline.
create table public.card_batch_event (
  event_id   uuid primary key default gen_random_uuid(),
  batch_id   uuid not null references public.card_batch (batch_id) on delete cascade,
  gym_id     uuid not null references public.gym (gym_id),
  status     text not null,
  note       text not null default '',
  actor      uuid references public.app_user (user_id) on delete set null,
  created_at timestamptz not null default now()
);
create index card_batch_event_batch on public.card_batch_event (batch_id, created_at);

alter table public.card_batch_event enable row level security;
create policy card_batch_event_read on public.card_batch_event for select to authenticated
  using (gym_id = (select public.my_gym_id()) or (select public.is_platform_admin()));
revoke all on public.card_batch_event from anon, authenticated;
grant select on public.card_batch_event to authenticated;

-- Orders made before this change start their timeline with their status.
insert into public.card_batch_event (batch_id, gym_id, status, created_at)
select b.batch_id, b.gym_id, b.status, b.ordered_at from public.card_batch b;

-- ---------- Logos for printed cards ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-designs', 'card-designs', false, 2097152, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "Card designs: read own gym" on storage.objects for select to authenticated
  using (
    bucket_id = 'card-designs'
    and ((storage.foldername(name))[1] = (select public.my_gym_id())::text
         or (select public.is_platform_admin()))
  );
create policy "Card designs: owner uploads" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'card-designs'
    and public.can_write_gym_files((storage.foldername(name))[1], array['owner'])
  );

-- ---------- Helpers (internal) ----------

create or replace function public.card_batch_step(
  p_batch public.card_batch, p_status text, p_note text, p_actor uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.card_batch b set status = p_status where b.batch_id = p_batch.batch_id;
  insert into public.card_batch_event (batch_id, gym_id, status, note, actor)
  values (p_batch.batch_id, p_batch.gym_id, p_status, coalesce(p_note, ''), p_actor);
end
$$;

create or replace function public.card_status_label(p_status text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_status
    when 'requested' then 'Requested' when 'quoted' then 'Quote ready'
    when 'payment_sent' then 'Payment sent' when 'paid' then 'Paid'
    when 'ordered' then 'Ordered' when 'printing' then 'Printing'
    when 'shipped' then 'Shipped' when 'received' then 'Received'
    when 'cancelled' then 'Cancelled' else p_status end
$$;

-- The owner's order, locked for a change.
create or replace function public.owner_card_batch(p_user public.app_user, p_batch_id uuid)
returns public.card_batch
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch public.card_batch;
begin
  select * into v_batch from public.card_batch b
  where b.batch_id = p_batch_id and b.gym_id = p_user.gym_id
  for update;
  if not found then
    raise exception 'batch_not_found';
  end if;
  return v_batch;
end
$$;

-- ---------- The owner ----------

create or replace function public.owner_request_cards(
  p_quantity integer, p_kind text, p_logo_path text, p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user public.app_user;
  v_gym  public.gym;
  v_id   uuid;
begin
  v_user := public.require_gym_writer(array['owner']);
  if p_quantity is null or p_quantity < 10 or p_quantity > 5000 then
    raise exception 'bad_quantity';
  end if;
  if p_kind not in ('plain', 'branded') then
    raise exception 'bad_kind';
  end if;
  if p_logo_path is not null and p_logo_path not like v_user.gym_id::text || '/%' then
    raise exception 'bad_path';
  end if;
  select * into v_gym from public.gym g where g.gym_id = v_user.gym_id;

  insert into public.card_batch
    (gym_id, quantity, chip_type, price_centavos, status, kind, notes, logo_path, requested_by)
  values
    (v_user.gym_id, p_quantity, 'NTAG215', 0, 'requested', p_kind,
     left(coalesce(p_notes, ''), 500), p_logo_path, v_user.user_id)
  returning batch_id into v_id;

  insert into public.card_batch_event (batch_id, gym_id, status, note, actor)
  values (v_id, v_user.gym_id, 'requested', '', v_user.user_id);
  perform public.log_gym(v_user.gym_id, v_user.user_id, 'cards_requested',
    p_quantity || case when p_kind = 'plain' then ' plain' else ' printed' end || ' cards');
  perform public.notify_admins('card_request', v_gym.gym_name || ' ordered ' || p_quantity || ' cards',
    case when p_kind = 'plain' then 'Plain cards.' else 'Printed with their logo.' end || ' Send them a quote.',
    '/admin/card-orders');
  return v_id;
end
$$;

create or replace function public.owner_cancel_card_order(p_batch_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  public.app_user;
  v_batch public.card_batch;
  v_gym   public.gym;
begin
  v_user := public.require_gym_writer(array['owner']);
  v_batch := public.owner_card_batch(v_user, p_batch_id);
  if v_batch.status not in ('requested', 'quoted') then
    raise exception 'order_not_cancellable';
  end if;
  select * into v_gym from public.gym g where g.gym_id = v_user.gym_id;
  perform public.card_batch_step(v_batch, 'cancelled', 'Cancelled by the owner', v_user.user_id);
  perform public.log_gym(v_user.gym_id, v_user.user_id, 'card_order_cancelled', v_batch.quantity || ' cards');
  perform public.notify_admins('card_order', v_gym.gym_name || ' cancelled a card order',
    v_batch.quantity || ' cards.', '/admin/card-orders');
end
$$;

create or replace function public.owner_send_card_payment(
  p_batch_id uuid, p_method text, p_reference text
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
begin
  v_user := public.require_gym_writer(array['owner']);
  v_batch := public.owner_card_batch(v_user, p_batch_id);
  if v_batch.status <> 'quoted' then
    raise exception 'order_not_payable';
  end if;
  if p_method not in ('cash', 'gcash', 'maya', 'other') then
    raise exception 'bad_method';
  end if;
  if p_method in ('gcash', 'maya') and v_ref is null then
    raise exception 'reference_required';
  end if;
  select * into v_gym from public.gym g where g.gym_id = v_user.gym_id;

  update public.card_batch b
  set payment_method = p_method, payment_reference = left(v_ref, 80), payment_sent_at = now()
  where b.batch_id = v_batch.batch_id;
  perform public.card_batch_step(v_batch, 'payment_sent',
    upper(p_method) || coalesce(' · ' || v_ref, ''), v_user.user_id);
  perform public.log_gym(v_user.gym_id, v_user.user_id, 'card_payment_sent', public.peso_text(v_batch.price_centavos));
  perform public.notify_admins('card_order', v_gym.gym_name || ' paid for cards',
    public.peso_text(v_batch.price_centavos) || ' by ' || upper(p_method) || coalesce(', ref ' || v_ref, '') || '. Confirm the payment.',
    '/admin/card-orders');
end
$$;

create or replace function public.owner_mark_cards_received(p_batch_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  public.app_user;
  v_batch public.card_batch;
  v_gym   public.gym;
begin
  v_user := public.require_gym_writer(array['owner']);
  v_batch := public.owner_card_batch(v_user, p_batch_id);
  if v_batch.status not in ('shipped', 'printing', 'paid', 'ordered') then
    raise exception 'order_not_shipped';
  end if;
  select * into v_gym from public.gym g where g.gym_id = v_user.gym_id;
  perform public.card_batch_step(v_batch, 'received', 'Received by the gym', v_user.user_id);
  perform public.log_gym(v_user.gym_id, v_user.user_id, 'cards_received', v_batch.quantity || ' cards');
  perform public.notify_admins('card_order', v_gym.gym_name || ' received their cards',
    'Register the card list (UID, number) so the cards can be linked.', '/admin/card-orders');
end
$$;

-- ---------- The platform admin ----------

create or replace function public.admin_quote_card_order(
  p_batch_id uuid, p_price_centavos integer, p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin public.app_user;
  v_batch public.card_batch;
begin
  v_admin := public.require_admin();
  select * into v_batch from public.card_batch b where b.batch_id = p_batch_id for update;
  if not found then
    raise exception 'batch_not_found';
  end if;
  if v_batch.status not in ('requested', 'quoted') then
    raise exception 'order_not_quotable';
  end if;
  if p_price_centavos is null or p_price_centavos <= 0 then
    raise exception 'bad_price';
  end if;
  update public.card_batch b
  set price_centavos = p_price_centavos, quote_note = left(coalesce(p_note, ''), 500)
  where b.batch_id = p_batch_id;
  perform public.card_batch_step(v_batch, 'quoted', public.peso_text(p_price_centavos), v_admin.user_id);
  perform public.log_admin('batch_status_changed', v_batch.gym_id,
    'Quoted ' || public.peso_text(p_price_centavos) || ' for ' || v_batch.quantity || ' cards');
  perform public.notify_gym(v_batch.gym_id, false, 'card_order', 'Your card order quote is ready',
    v_batch.quantity || ' cards: ' || public.peso_text(p_price_centavos) || '. Open Card orders to pay.',
    '/card-orders');
end
$$;

-- Replaces the version in 20261126000000: more statuses, the timeline and a
-- notification for the gym.
create or replace function public.admin_set_batch_status(p_batch_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin public.app_user;
  v_batch public.card_batch;
begin
  v_admin := public.require_admin();
  if p_status not in ('paid', 'ordered', 'printing', 'shipped', 'received', 'cancelled') then
    raise exception 'bad_status';
  end if;
  select * into v_batch from public.card_batch b where b.batch_id = p_batch_id for update;
  if not found then
    raise exception 'batch_not_found';
  end if;
  if v_batch.status = p_status then
    return;
  end if;
  perform public.card_batch_step(v_batch, p_status, '', v_admin.user_id);
  perform public.log_admin('batch_status_changed', v_batch.gym_id,
    'Order of ' || v_batch.quantity || ' cards: ' || v_batch.status || ' -> ' || p_status);
  perform public.notify_gym(v_batch.gym_id, false, 'card_order',
    'Card order: ' || public.card_status_label(p_status),
    v_batch.quantity || ' cards.' || case p_status
      when 'paid' then ' Payment confirmed, thank you!'
      when 'shipped' then ' On the way. Mark it received when it arrives.'
      when 'cancelled' then ' Contact FitTap if this is unexpected.'
      else '' end,
    '/card-orders');
end
$$;

revoke all on function
  public.card_batch_step(public.card_batch, text, text, uuid),
  public.card_status_label(text),
  public.owner_card_batch(public.app_user, uuid),
  public.owner_request_cards(integer, text, text, text),
  public.owner_cancel_card_order(uuid),
  public.owner_send_card_payment(uuid, text, text),
  public.owner_mark_cards_received(uuid),
  public.admin_quote_card_order(uuid, integer, text),
  public.admin_set_batch_status(uuid, text)
from public, anon, authenticated, service_role;

grant execute on function
  public.owner_request_cards(integer, text, text, text),
  public.owner_cancel_card_order(uuid),
  public.owner_send_card_payment(uuid, text, text),
  public.owner_mark_cards_received(uuid),
  public.admin_quote_card_order(uuid, integer, text),
  public.admin_set_batch_status(uuid, text)
to authenticated;
