-- =====================================================================
-- FitTap: walk-in price and proof of payment (built 2026-12-23).
--
-- 1. set_walk_in_price(): the owner changes only the walk-in price from the
--    Walk-in screen (above zero), without touching the other settings.
-- 2. A picture of the member's GCash/Maya receipt instead of (or with) the
--    reference number, on Register member, Renew and Walk-in:
--    - payment.proof_path / walk_in.proof_path, and proof_deleted_at once the
--      picture is gone (deleted after 90 days, or the member's data removed).
--    - Rule: GCash/Maya needs a reference number OR a picture (or a picture
--      that was deleted). Cash needs neither.
--    - New private bucket member-payment-proofs (folder = gym id, JPEG/PNG,
--      500 KB). NOT payment-proofs: staff can read that one, and its cleanup
--      would delete these pictures after 1 day.
--      Upload: owner and staff of the gym. Open: only the gym's owner (not
--      staff, not other gyms, not the FitTap admin, also not in View as gym).
--    - register_member, renew_membership and record_walk_in get
--      p_proof_path default null, so the website before this change keeps
--      working. The old versions are dropped (one version per function).
--    - cash_day_report and the payments CSV say if there is a picture; only
--      the owner gets the path from cash_day_report.
--    - queue_orphan_files knows the new bucket (unused uploads go, used stay).
--    - Daily job: pictures are deleted 90 days after the payment; the payment
--      stays ("Picture deleted after 90 days").
--    - anonymize_member_row also deletes the member's receipt pictures.
-- =====================================================================

-- ---------- 1. Columns and the new rule ----------

alter table public.payment
  add column proof_path text,
  add column proof_deleted_at timestamptz;
alter table public.walk_in
  add column proof_path text,
  add column proof_deleted_at timestamptz;

-- The old rule "GCash/Maya needs a reference number" had no name of its own:
-- find it by what it checks, and drop it.
do $$
declare
  v record;
begin
  for v in
    select c.conrelid::regclass as tbl, c.conname
    from pg_constraint c
    where c.contype = 'c'
      and c.conrelid in ('public.payment'::regclass, 'public.walk_in'::regclass)
      and pg_get_constraintdef(c.oid) like '%reference_no%'
  loop
    execute format('alter table %s drop constraint %I', v.tbl, v.conname);
  end loop;
end $$;

-- GCash/Maya: a reference number or a picture. proof_deleted_at counts as a
-- picture, so the 90-day job can delete it from a payment without a number.
alter table public.payment add constraint payment_reference_or_proof check (
  method not in ('gcash', 'maya')
  or length(trim(coalesce(reference_no, ''))) > 0
  or proof_path is not null
  or proof_deleted_at is not null);
alter table public.walk_in add constraint walk_in_reference_or_proof check (
  method not in ('gcash', 'maya')
  or length(trim(coalesce(reference_no, ''))) > 0
  or proof_path is not null
  or proof_deleted_at is not null);

-- For the 90-day job.
create index payment_proof_time on public.payment (paid_at) where proof_path is not null;
create index walk_in_proof_time on public.walk_in (visited_at) where proof_path is not null;

-- ---------- 2. The private bucket and who may use it ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('member-payment-proofs', 'member-payment-proofs', false, 512000, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Only an active owner of that gym. Not the platform admin (also not in View
-- as gym), not staff.
create or replace function public.can_open_payment_proofs(p_folder text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_user u
    where u.user_id = auth.uid()
      and u.is_active
      and u.role = 'owner'
      and u.gym_id::text = p_folder
  )
$$;

create policy "Member payment proofs: owner and staff upload" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'member-payment-proofs'
    and public.can_write_gym_files((storage.foldername(name))[1], array['owner', 'staff'])
  );

create policy "Member payment proofs: only the owner opens" on storage.objects for select to authenticated
  using (
    bucket_id = 'member-payment-proofs'
    and public.can_open_payment_proofs((storage.foldername(name))[1])
  );
-- No update or delete policy: files are never changed; the cleanup job
-- (service role) deletes them.

-- A picture path for the gym's payment: in the gym's folder and uploaded.
-- null = no picture. Anything else raises bad_proof_path.
create or replace function public.checked_proof_path(p_path text, p_gym_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_path text := nullif(trim(coalesce(p_path, '')), '');
begin
  if v_path is null then
    return null;
  end if;
  if v_path not like p_gym_id::text || '/%' or v_path like '%..%'
     or not exists (select 1 from storage.objects o
                    where o.bucket_id = 'member-payment-proofs' and o.name = v_path) then
    raise exception 'bad_proof_path';
  end if;
  return v_path;
end
$$;

-- What the gym's payment rule needs: GCash/Maya with a number or a picture.
-- Returns the picture path to keep (only for GCash/Maya).
create or replace function public.payment_proof_for(p_method text, p_reference_no text, p_proof_path text, p_gym_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_path text;
begin
  if p_method not in ('gcash', 'maya') then
    return null;   -- cash: no number, no picture
  end if;
  v_path := public.checked_proof_path(p_proof_path, p_gym_id);
  if v_path is null and length(trim(coalesce(p_reference_no, ''))) = 0 then
    raise exception 'proof_or_reference_required';
  end if;
  return v_path;
end
$$;

-- ---------- 3. Register, renew, walk-in: with the picture ----------

drop function public.register_member(text, text, text, text, text, uuid, text, text, boolean);

-- Same as 20261223010000, plus p_proof_path.
create function public.register_member(
  p_full_name       text,
  p_phone           text,
  p_email           text,
  p_photo_path      text,
  p_consent_version text,
  p_plan_id         uuid,
  p_method          text,
  p_reference_no    text,
  p_text_consent    boolean default false,
  p_proof_path      text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user       public.app_user;
  v_plan       public.plan;
  v_today      date := public.manila_today();
  v_number     integer;
  v_member_id  uuid;
  v_ms_id      uuid;
  v_proof      text;
begin
  v_user := public.require_gym_writer(array['owner', 'staff']);

  select * into v_plan from public.plan p
  where p.plan_id = p_plan_id and p.gym_id = v_user.gym_id and p.is_active;
  if not found then
    raise exception 'plan_not_found';
  end if;
  if p_photo_path is null or p_photo_path not like v_user.gym_id::text || '/%' then
    raise exception 'photo_required';
  end if;
  if length(trim(coalesce(p_consent_version, ''))) = 0 then
    raise exception 'consent_required';
  end if;
  v_proof := public.payment_proof_for(p_method, p_reference_no, p_proof_path, v_user.gym_id);

  update public.gym g set next_member_number = g.next_member_number + 1
  where g.gym_id = v_user.gym_id
  returning g.next_member_number - 1 into v_number;

  insert into public.member
    (gym_id, member_number, full_name, phone, email, photo_url, consent_at, consent_version,
     text_consent_at)
  values
    (v_user.gym_id, v_number, trim(p_full_name), p_phone, nullif(trim(p_email), ''),
     p_photo_path, now(), trim(p_consent_version),
     case when coalesce(p_text_consent, false) then now() end)
  returning member_id into v_member_id;

  insert into public.membership (gym_id, member_id, plan_id, start_date, end_date, created_by)
  values (v_user.gym_id, v_member_id, v_plan.plan_id, v_today,
          v_today + v_plan.duration_days - 1, v_user.user_id)
  returning membership_id into v_ms_id;

  insert into public.payment (gym_id, membership_id, amount_centavos, method, reference_no, proof_path, recorded_by)
  values (v_user.gym_id, v_ms_id, v_plan.price_centavos, p_method,
          case when p_method in ('gcash', 'maya') then nullif(trim(p_reference_no), '') end,
          v_proof, v_user.user_id);

  return v_member_id;
end
$$;

drop function public.renew_membership(uuid, uuid, integer, text, text);

-- Same as 20261126000000, plus p_proof_path.
create function public.renew_membership(
  p_member_id       uuid,
  p_plan_id         uuid,
  p_amount_centavos integer,
  p_method          text,
  p_reference_no    text,
  p_proof_path      text default null
)
returns public.membership
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  public.app_user;
  v_plan  public.plan;
  v_today date := public.manila_today();
  v_start date;
  v_ms    public.membership;
  v_proof text;
begin
  v_user := public.require_gym_writer(array['owner', 'staff']);

  -- Locking the member stops two renewals from overlapping.
  perform 1 from public.member m
  where m.member_id = p_member_id and m.gym_id = v_user.gym_id
    and m.status = 'active' and m.anonymized_at is null
  for update;
  if not found then
    raise exception 'member_not_found';
  end if;

  select * into v_plan from public.plan p
  where p.plan_id = p_plan_id and p.gym_id = v_user.gym_id and p.is_active;
  if not found then
    raise exception 'plan_not_found';
  end if;
  v_proof := public.payment_proof_for(p_method, p_reference_no, p_proof_path, v_user.gym_id);

  v_start := public.renewal_start(p_member_id, v_today);

  insert into public.membership (gym_id, member_id, plan_id, start_date, end_date, created_by)
  values (v_user.gym_id, p_member_id, v_plan.plan_id, v_start,
          v_start + v_plan.duration_days - 1, v_user.user_id)
  returning * into v_ms;

  insert into public.payment (gym_id, membership_id, amount_centavos, method, reference_no, proof_path, recorded_by)
  values (v_user.gym_id, v_ms.membership_id, p_amount_centavos, p_method,
          case when p_method in ('gcash', 'maya') then nullif(trim(p_reference_no), '') end,
          v_proof, v_user.user_id);

  return v_ms;
end
$$;

drop function public.record_walk_in(text, integer, text, text);

-- Same as 20261126000000, plus p_proof_path. The time is always filled in by
-- the server.
create function public.record_walk_in(
  p_guest_name      text,
  p_amount_centavos integer,
  p_method          text,
  p_reference_no    text,
  p_proof_path      text default null
)
returns public.walk_in
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  public.app_user;
  v_row   public.walk_in;
  v_proof text;
begin
  v_user := public.require_gym_writer(array['owner', 'staff']);
  v_proof := public.payment_proof_for(p_method, p_reference_no, p_proof_path, v_user.gym_id);
  insert into public.walk_in (gym_id, guest_name, amount_centavos, method, reference_no, proof_path, recorded_by)
  values (v_user.gym_id, nullif(trim(p_guest_name), ''), p_amount_centavos, p_method,
          case when p_method in ('gcash', 'maya') then nullif(trim(p_reference_no), '') end,
          v_proof, v_user.user_id)
  returning * into v_row;
  return v_row;
end
$$;

-- ---------- 4. The walk-in price (owner only) ----------

create or replace function public.set_walk_in_price(p_centavos integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user public.app_user;
  v_old  integer;
begin
  v_user := public.require_gym_writer(array['owner']);
  if p_centavos is null or p_centavos <= 0 or p_centavos > 100000000 then
    raise exception 'bad_price';
  end if;
  select g.walk_in_default_centavos into v_old from public.gym g
  where g.gym_id = v_user.gym_id for update;
  if v_old = p_centavos then
    return;
  end if;
  update public.gym g set walk_in_default_centavos = p_centavos
  where g.gym_id = v_user.gym_id;
  perform public.log_gym(v_user.gym_id, v_user.user_id, 'walk_in_price_changed',
    public.peso_text(v_old) || ' to ' || public.peso_text(p_centavos));
end
$$;

-- ---------- 5. Cash closing: is there a picture? ----------
-- Same as 20261223100000, plus per item: has_proof, proof_deleted, and
-- proof_path for the gym's own owner only (never staff or the admin).

create or replace function public.cash_day_report(p_day date, p_gym_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_gym     uuid;
  v_full    boolean;
  v_owner   boolean;
  v_closing public.cash_closing;
  v_items   jsonb;
begin
  if p_day is null or p_day > public.manila_today() then
    raise exception 'bad_day';
  end if;
  select s.gym_id, s.full_view into v_gym, v_full from public.cash_report_scope(p_day, p_gym_id) s;
  v_owner := public.can_open_payment_proofs(v_gym::text);
  select * into v_closing from public.cash_closing c where c.gym_id = v_gym and c.day = p_day;

  with rows as (
    -- Membership payments: "new" for the member's first membership.
    select p.paid_at as at,
           case when ms.membership_id = (
                  select first.membership_id from public.membership first
                  where first.member_id = ms.member_id
                  order by first.created_at, first.membership_id limit 1)
                then 'new' else 'renewal' end as kind,
           coalesce(m.full_name, 'Member') as name,
           p.method, p.amount_centavos as amount, p.reference_no as reference,
           p.recorded_by, p.proof_path, p.proof_deleted_at
    from public.payment p
    join public.membership ms on ms.membership_id = p.membership_id
    left join public.member m on m.member_id = ms.member_id
    where p.gym_id = v_gym
      and p.paid_at >= (p_day::timestamp at time zone 'Asia/Manila')
      and p.paid_at < ((p_day + 1)::timestamp at time zone 'Asia/Manila')
      and (v_full or p.recorded_by = auth.uid())
    union all
    select w.visited_at, 'walk_in', coalesce(nullif(trim(w.guest_name), ''), 'Walk-in guest'),
           w.method, w.amount_centavos, w.reference_no, w.recorded_by, w.proof_path, w.proof_deleted_at
    from public.walk_in w
    where w.gym_id = v_gym
      and w.visited_at >= (p_day::timestamp at time zone 'Asia/Manila')
      and w.visited_at < ((p_day + 1)::timestamp at time zone 'Asia/Manila')
      and (v_full or w.recorded_by = auth.uid())
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'at', r.at, 'kind', r.kind, 'name', r.name, 'method', r.method,
           'amount_centavos', r.amount, 'reference', r.reference,
           'recorded_by', coalesce(u.display_name, 'Someone'),
           'after_closing', v_closing.closed_at is not null and r.at > v_closing.closed_at,
           'has_proof', r.proof_path is not null,
           'proof_deleted', r.proof_path is null and r.proof_deleted_at is not null,
           'proof_path', case when v_owner then r.proof_path end
         ) order by r.at), '[]'::jsonb)
  into v_items
  from rows r left join public.app_user u on u.user_id = r.recorded_by;

  return jsonb_build_object(
    'day', p_day,
    'full_view', v_full,
    'items', v_items,
    'by_method', (select coalesce(jsonb_object_agg(x.k, x.total), '{}'::jsonb) from (
        select i ->> 'method' as k, sum((i ->> 'amount_centavos')::integer) as total
        from jsonb_array_elements(v_items) i group by 1) x),
    'by_kind', (select coalesce(jsonb_object_agg(x.k, x.total), '{}'::jsonb) from (
        select i ->> 'kind' as k, sum((i ->> 'amount_centavos')::integer) as total
        from jsonb_array_elements(v_items) i group by 1) x),
    'by_staff', (select coalesce(jsonb_agg(jsonb_build_object('name', x.k, 'total', x.total, 'count', x.n)
                                 order by x.total desc), '[]'::jsonb) from (
        select i ->> 'recorded_by' as k, sum((i ->> 'amount_centavos')::integer) as total, count(*) as n
        from jsonb_array_elements(v_items) i group by 1) x),
    'total_centavos', (select coalesce(sum((i ->> 'amount_centavos')::integer), 0)
                       from jsonb_array_elements(v_items) i),
    -- Expected cash in the drawer: everyone's cash that day (staff count the whole drawer).
    'expected_cash_centavos', (
      select coalesce(sum(t.amount), 0) from (
        select p.amount_centavos as amount from public.payment p
        where p.gym_id = v_gym and p.method = 'cash'
          and p.paid_at >= (p_day::timestamp at time zone 'Asia/Manila')
      and p.paid_at < ((p_day + 1)::timestamp at time zone 'Asia/Manila')
        union all
        select w.amount_centavos from public.walk_in w
        where w.gym_id = v_gym and w.method = 'cash'
          and w.visited_at >= (p_day::timestamp at time zone 'Asia/Manila')
      and w.visited_at < ((p_day + 1)::timestamp at time zone 'Asia/Manila')) t),
    'closing', case when v_closing.closing_id is null then null else jsonb_build_object(
        'expected_cash_centavos', v_closing.expected_cash_centavos,
        'counted_cash_centavos', v_closing.counted_cash_centavos,
        'difference_centavos', v_closing.counted_cash_centavos - v_closing.expected_cash_centavos,
        'note', v_closing.note,
        'closed_by', coalesce((select u.display_name from public.app_user u
                               where u.user_id = v_closing.closed_by), 'Someone'),
        'closed_at', v_closing.closed_at) end
  );
end
$$;

-- ---------- 6. CSV export: a "picture" column (yes/no) ----------
-- Same as 20261223100000, plus 'picture' on payment rows. Never the path.

create or replace function public.export_gym_data(
  p_kind    text,
  p_from    date default null,
  p_to      date default null,
  p_gym_id  uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today  date := public.manila_today();
  v_admin  boolean := public.is_platform_admin();
  v_gym    uuid;
  v_rows   jsonb;
  v_count  integer;
  v_detail text;
begin
  if v_admin then
    if p_gym_id is null or not exists (select 1 from public.gym g where g.gym_id = p_gym_id) then
      raise exception 'gym_not_found';
    end if;
    v_gym := p_gym_id;
  else
    v_gym := (public.require_gym_reader(array['owner'])).gym_id;
  end if;

  if p_kind not in ('payments', 'checkins', 'members') then
    raise exception 'bad_export_kind';
  end if;
  if p_kind <> 'members' then
    if p_from is null or p_to is null or p_from > p_to or p_to > v_today then
      raise exception 'bad_range';
    end if;
    if p_to - p_from > 365 then
      raise exception 'range_too_long';
    end if;
  end if;

  if p_kind = 'payments' then
    select coalesce(jsonb_agg(r order by r ->> 'at'), '[]'::jsonb) into v_rows
    from (
      select jsonb_build_object(
               'at', p.paid_at, 'type', 'membership', 'name', mb.full_name,
               'member_number', mb.member_number, 'plan', pl.plan_name,
               'amount_centavos', p.amount_centavos, 'method', p.method,
               'reference', p.reference_no, 'recorded_by', u.display_name,
               'picture', case when p.proof_path is not null then 'yes' else 'no' end) as r
      from public.payment p
      join public.membership ms on ms.membership_id = p.membership_id
      join public.member mb on mb.member_id = ms.member_id
      join public.plan pl on pl.plan_id = ms.plan_id
      left join public.app_user u on u.user_id = p.recorded_by
      where p.gym_id = v_gym
        and p.paid_at >= (p_from::timestamp at time zone 'Asia/Manila')
        and p.paid_at < ((p_to + 1)::timestamp at time zone 'Asia/Manila')
      union all
      select jsonb_build_object(
               'at', w.visited_at, 'type', 'walk_in', 'name', coalesce(w.guest_name, ''),
               'member_number', null, 'plan', 'Walk-in',
               'amount_centavos', w.amount_centavos, 'method', w.method,
               'reference', w.reference_no, 'recorded_by', u.display_name,
               'picture', case when w.proof_path is not null then 'yes' else 'no' end)
      from public.walk_in w
      left join public.app_user u on u.user_id = w.recorded_by
      where w.gym_id = v_gym
        and w.visited_at >= (p_from::timestamp at time zone 'Asia/Manila')
        and w.visited_at < ((p_to + 1)::timestamp at time zone 'Asia/Manila')
    ) t;
  elsif p_kind = 'checkins' then
    select coalesce(jsonb_agg(jsonb_build_object(
             'at', c.scanned_at, 'name', coalesce(mb.full_name, ''),
             'member_number', mb.member_number, 'result', c.result, 'source', c.source,
             'scanner', coalesce(s.scanner_name, ''), 'card_number', coalesce(nc.card_number, ''))
           order by c.scanned_at), '[]'::jsonb) into v_rows
    from public.checkin c
    left join public.member mb on mb.member_id = c.member_id
    left join public.scanner s on s.scanner_id = c.scanner_id
    left join public.nfc_card nc on nc.card_uid = c.card_uid and nc.gym_id = c.gym_id
    where c.gym_id = v_gym
      and c.scanned_at >= (p_from::timestamp at time zone 'Asia/Manila')
        and c.scanned_at < ((p_to + 1)::timestamp at time zone 'Asia/Manila');
  else
    select coalesce(jsonb_agg(jsonb_build_object(
             'member_number', mb.member_number, 'name', mb.full_name,
             'phone', coalesce(mb.phone, ''), 'email', coalesce(mb.email, ''),
             'status', mb.status, 'access', a.state,
             'plan', coalesce(last_ms.plan_name, ''), 'start_date', last_ms.start_date,
             'end_date', last_ms.end_date,
             'card_number', coalesce((select string_agg(nc.card_number, ' ' order by nc.card_number)
                                      from public.nfc_card nc
                                      where nc.member_id = mb.member_id and nc.status = 'active'
                                        and nc.card_number is not null), ''),
             'registered', (mb.created_at at time zone 'Asia/Manila')::date,
             'text_ok', mb.text_consent_at is not null)
           order by mb.member_number), '[]'::jsonb) into v_rows
    from public.member mb
    cross join lateral public.member_access(mb.member_id, v_today) a
    left join lateral (
      select pl.plan_name, ms.start_date, ms.end_date
      from public.membership ms join public.plan pl on pl.plan_id = ms.plan_id
      where ms.member_id = mb.member_id and ms.status <> 'cancelled'
      order by ms.end_date desc limit 1
    ) last_ms on true
    where mb.gym_id = v_gym and mb.anonymized_at is null;
  end if;

  v_count := jsonb_array_length(v_rows);
  v_detail := initcap(p_kind) || ' CSV: '
    || case when p_kind = 'members' then v_count || case v_count when 1 then ' member' else ' members' end
       else to_char(p_from, 'Mon DD, YYYY') || ' to ' || to_char(p_to, 'Mon DD, YYYY') || ', '
            || v_count || case v_count when 1 then ' row' else ' rows' end end;
  if v_admin then
    perform public.log_admin('data_exported', v_gym, v_detail);
  else
    perform public.log_gym(v_gym, auth.uid(), 'data_exported', v_detail);
  end if;

  return jsonb_build_object('kind', p_kind, 'from', p_from, 'to', p_to, 'rows', v_rows);
end
$$;

-- ---------- 7. Cleaning up pictures ----------

-- Same as 20261223020000, plus the new bucket: a picture no payment or
-- walk-in points to (an upload whose save failed) is removed; used ones stay.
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
      or (o.bucket_id = 'member-payment-proofs'
        and not exists (select 1 from public.payment p where p.proof_path = o.name)
        and not exists (select 1 from public.walk_in w where w.proof_path = o.name))
    )
  on conflict (bucket, path) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end
$$;

-- Daily: receipt pictures are deleted 90 days after the payment. The payment
-- stays, marked with proof_deleted_at ("Picture deleted after 90 days"). The
-- files go on the cleanup list now (the storage cleanup at 19:00 UTC deletes
-- them). Returns how many pictures.
create or replace function public.delete_old_payment_proofs()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_path  text;
begin
  for v_path in
    with p as (
      update public.payment p
      set proof_path = null, proof_deleted_at = now()
      from (select p2.payment_id, p2.proof_path as old_path from public.payment p2
            where p2.proof_path is not null and p2.paid_at < now() - interval '90 days') old
      where p.payment_id = old.payment_id
      returning old.old_path
    ), w as (
      update public.walk_in w
      set proof_path = null, proof_deleted_at = now()
      from (select w2.walkin_id, w2.proof_path as old_path from public.walk_in w2
            where w2.proof_path is not null and w2.visited_at < now() - interval '90 days') old
      where w.walkin_id = old.walkin_id
      returning old.old_path
    )
    select old_path from p union all select old_path from w
  loop
    perform public.queue_file_removal('member-payment-proofs', v_path, 'receipt picture after 90 days');
    v_count := v_count + 1;
  end loop;
  return v_count;
end
$$;

-- Same as 20261210070000, plus: the member's receipt pictures are deleted
-- too (payments stay, marked "picture deleted").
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
  v_path  text;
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

  for v_path in
    with old as (
      select p.payment_id, p.proof_path as old_path
      from public.payment p
      join public.membership ms on ms.membership_id = p.membership_id
      where ms.member_id = p_member_id and p.proof_path is not null
    )
    update public.payment p
    set proof_path = null, proof_deleted_at = now()
    from old
    where p.payment_id = old.payment_id
    returning old.old_path
  loop
    perform public.queue_file_removal('member-payment-proofs', v_path, 'member anonymized');
  end loop;

  update public.nfc_card c set status = 'disabled'
  where c.member_id = p_member_id and c.status = 'active';
  update public.link_request l set status = 'cancelled'
  where l.member_id = p_member_id and l.status = 'pending';

  perform public.log_gym(v_gym, p_actor, 'member_anonymized', 'Member #' || v_num || coalesce(p_note, ''));
  return true;
end
$$;

-- ---------- 8. Access ----------
-- New functions get execute for everyone by default in Supabase: take it
-- away, then give back only what the website needs.

revoke all on function
  public.can_open_payment_proofs(text),
  public.checked_proof_path(text, uuid),
  public.payment_proof_for(text, text, text, uuid),
  public.register_member(text, text, text, text, text, uuid, text, text, boolean, text),
  public.renew_membership(uuid, uuid, integer, text, text, text),
  public.record_walk_in(text, integer, text, text, text),
  public.set_walk_in_price(integer),
  public.delete_old_payment_proofs(),
  public.anonymize_member_row(uuid, uuid, text),
  public.queue_orphan_files()
from public, anon, authenticated, service_role;

-- The storage policy calls can_open_payment_proofs as the signed-in user.
grant execute on function
  public.can_open_payment_proofs(text),
  public.register_member(text, text, text, text, text, uuid, text, text, boolean, text),
  public.renew_membership(uuid, uuid, integer, text, text, text),
  public.record_walk_in(text, integer, text, text, text),
  public.set_walk_in_price(integer)
to authenticated;

-- 18:45 UTC = 2:45 AM Manila: after the anonymize job (18:30), before the
-- storage cleanup (19:00) that deletes the files.
select cron.schedule('fittap-payment-proofs-90-days', '45 18 * * *',
                     $$select public.delete_old_payment_proofs()$$);
