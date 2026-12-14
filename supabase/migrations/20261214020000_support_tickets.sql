-- =====================================================================
-- FitTap: scanner repair tickets (#38). Plan and decisions: docs/roadmap.md
-- "Support chat, repair tickets, email".
--
-- - support_ticket + ticket_event (every change and comment = one event,
--   the ticket's timeline). Owners AND staff create tickets and comment;
--   only the owner closes ("Solved, thanks"); the platform admin can do
--   anything, including reopening.
-- - Suspended gyms can still use Support (they may need it for billing).
-- - Automatic "scanner offline" tickets: offline > 30 minutes, only 6 AM to
--   10 PM Manila, one per outage; "Back online at ..." event when it
--   returns, the ticket stays open for the admin.
-- - Resolved for 7 days with no reply: closed automatically.
-- - Retention: tickets 2 years after closing; photos 1 year after closing
--   (through the #30 storage cleanup).
-- - Photos: private bucket support-attachments, folder = gym id.
-- =====================================================================

create table public.support_ticket (
  ticket_id        uuid primary key default gen_random_uuid(),
  ticket_number    integer not null,
  gym_id           uuid not null references public.gym (gym_id) on delete cascade,
  created_by       uuid references public.app_user (user_id) on delete set null,  -- null = automatic
  category         text not null check (category in
                     ('scanner_not_working', 'scanner_offline', 'card_linking', 'website', 'billing', 'other')),
  severity         text not null check (severity in ('critical', 'high', 'medium', 'low')),
  title            text not null check (char_length(title) between 1 and 80),
  description      text not null default '' check (char_length(description) <= 2000),
  status           text not null default 'open'
                     check (status in ('open', 'in_progress', 'waiting_owner', 'resolved', 'closed')),
  scanner_id       uuid references public.scanner (scanner_id) on delete set null,
  scanner_snapshot jsonb,
  attachment_paths text[] not null default '{}',
  spare_sent_at    timestamptz,
  outage_since     timestamptz,     -- automatic tickets: the last_seen_at of the outage
  back_online_at   timestamptz,
  resolved_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  closed_at        timestamptz,
  unique (gym_id, ticket_number)
);
create index support_ticket_gym on public.support_ticket (gym_id, created_at desc);
-- One automatic ticket per outage.
create unique index support_ticket_outage on public.support_ticket (scanner_id, outage_since)
  where outage_since is not null;

create table public.ticket_event (
  event_id         uuid primary key default gen_random_uuid(),
  ticket_id        uuid not null references public.support_ticket (ticket_id) on delete cascade,
  gym_id           uuid not null references public.gym (gym_id) on delete cascade,
  actor_id         uuid references public.app_user (user_id) on delete set null,
  actor_role       text not null check (actor_role in ('gym', 'admin', 'system')),
  kind             text not null check (kind in
                     ('created', 'comment', 'status', 'severity', 'spare_sent', 'back_online')),
  from_value       text,
  to_value         text,
  body             text not null default '' check (char_length(body) <= 2000),
  attachment_paths text[] not null default '{}',
  created_at       timestamptz not null default now()
);
create index ticket_event_ticket on public.ticket_event (ticket_id, created_at);

alter table public.support_ticket enable row level security;
alter table public.ticket_event enable row level security;
create policy support_ticket_read on public.support_ticket for select to authenticated
  using (gym_id = (select public.my_gym_id()) or (select public.is_platform_admin()));
create policy ticket_event_read on public.ticket_event for select to authenticated
  using (gym_id = (select public.my_gym_id()) or (select public.is_platform_admin()));
revoke all on public.support_ticket, public.ticket_event from anon, authenticated;
grant select on public.support_ticket, public.ticket_event to authenticated;

-- ---------- Photos ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support-attachments', 'support-attachments', false, 2097152, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "Support photos: read own gym" on storage.objects for select to authenticated
  using (
    bucket_id = 'support-attachments'
    and ((storage.foldername(name))[1] = (select public.my_gym_id())::text
         or (select public.is_platform_admin()))
  );
create policy "Support photos: gym uploads" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'support-attachments'
    and ((storage.foldername(name))[1] = (select public.my_gym_id())::text
         or (select public.is_platform_admin()))
  );

-- ---------- Helpers (internal) ----------

-- Photo paths must be in the gym's folder, at most 3.
create or replace function public.check_support_paths(p_gym_id uuid, p_paths text[])
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_path text;
begin
  if coalesce(cardinality(p_paths), 0) > 3 then
    raise exception 'too_many_photos';
  end if;
  foreach v_path in array coalesce(p_paths, '{}') loop
    if v_path not like p_gym_id::text || '/%' then
      raise exception 'bad_path';
    end if;
  end loop;
  return coalesce(p_paths, '{}');
end
$$;

create or replace function public.add_ticket_event(
  p_ticket public.support_ticket, p_actor uuid, p_role text, p_kind text,
  p_from text, p_to text, p_body text, p_paths text[]
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.ticket_event (ticket_id, gym_id, actor_id, actor_role, kind, from_value, to_value, body, attachment_paths)
  values (p_ticket.ticket_id, p_ticket.gym_id, p_actor, p_role, p_kind, p_from, p_to,
          coalesce(p_body, ''), coalesce(p_paths, '{}'));
  update public.support_ticket t set updated_at = now() where t.ticket_id = p_ticket.ticket_id;
$$;

create or replace function public.ticket_severity_label(p_severity text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_severity when 'critical' then 'CRITICAL' when 'high' then 'HIGH'
                         when 'medium' then 'MEDIUM' else 'LOW' end
$$;

-- What FitTap knows about a scanner now (taken by the server, so it cannot be faked).
create or replace function public.scanner_snapshot(p_scanner public.scanner)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'scanner_name', p_scanner.scanner_name,
    'online', p_scanner.last_seen_at is not null and p_scanner.last_seen_at > now() - interval '5 minutes',
    'last_seen_at', p_scanner.last_seen_at,
    'offline_minutes', case when p_scanner.last_seen_at is null
                              or p_scanner.last_seen_at > now() - interval '5 minutes' then null
                            else floor(extract(epoch from now() - p_scanner.last_seen_at) / 60)::int end,
    'firmware_version', p_scanner.firmware_version,
    'wifi_ssid', p_scanner.wifi_ssid,
    'wifi_rssi', p_scanner.wifi_rssi)
$$;

-- Creates a ticket (gym or automatic) and tells the admin (bell).
create or replace function public.insert_ticket(
  p_gym_id uuid, p_created_by uuid, p_category text, p_severity text, p_title text,
  p_description text, p_scanner public.scanner, p_paths text[], p_outage_since timestamptz
)
returns public.support_ticket
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.support_ticket;
  v_number integer;
  v_gym    public.gym;
begin
  select * into v_gym from public.gym g where g.gym_id = p_gym_id for update;   -- numbers in order
  select coalesce(max(t.ticket_number), 0) + 1 into v_number
  from public.support_ticket t where t.gym_id = p_gym_id;

  insert into public.support_ticket (ticket_number, gym_id, created_by, category, severity, title,
                                     description, scanner_id, scanner_snapshot, attachment_paths, outage_since)
  values (v_number, p_gym_id, p_created_by, p_category, p_severity, p_title, coalesce(p_description, ''),
          p_scanner.scanner_id,
          case when p_scanner.scanner_id is null then null else public.scanner_snapshot(p_scanner) end,
          coalesce(p_paths, '{}'), p_outage_since)
  returning * into v_ticket;

  perform public.add_ticket_event(v_ticket, p_created_by,
    case when p_created_by is null then 'system' else 'gym' end, 'created', null, null, '', '{}');

  perform public.notify_admins('ticket',
    '[' || public.ticket_severity_label(p_severity) || '] ' || v_gym.gym_name || ': ' || p_title,
    case when p_created_by is null then 'Opened automatically.' else 'New support ticket.' end,
    '/admin/tickets/' || v_ticket.ticket_id);
  return v_ticket;
end
$$;

-- ---------- Owner and staff ----------

create or replace function public.create_ticket(
  p_category text, p_severity text, p_title text, p_description text,
  p_scanner_id uuid, p_attachment_paths text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    public.app_user;
  v_scanner public.scanner;
  v_ticket  public.support_ticket;
  v_title   text := trim(coalesce(p_title, ''));
begin
  v_user := public.require_gym_reader(array['owner', 'staff']);   -- also while suspended
  if p_category not in ('scanner_not_working', 'scanner_offline', 'card_linking', 'website', 'billing', 'other') then
    raise exception 'bad_category';
  end if;
  if p_severity not in ('critical', 'high', 'medium', 'low') then
    raise exception 'bad_severity';
  end if;
  if char_length(v_title) not between 1 and 80 then
    raise exception 'bad_title';
  end if;
  if char_length(coalesce(p_description, '')) > 2000 then
    raise exception 'bad_text';
  end if;
  -- At most 5 tickets an hour per gym (automatic ones do not count).
  if (select count(*) from public.support_ticket t
      where t.gym_id = v_user.gym_id and t.created_by is not null
        and t.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too_many_tickets';
  end if;
  if p_scanner_id is not null then
    select * into v_scanner from public.scanner s
    where s.scanner_id = p_scanner_id and s.gym_id = v_user.gym_id;
    if not found then
      raise exception 'scanner_not_found';
    end if;
  end if;

  v_ticket := public.insert_ticket(v_user.gym_id, v_user.user_id, p_category, p_severity, v_title,
    trim(coalesce(p_description, '')), v_scanner,
    public.check_support_paths(v_user.gym_id, p_attachment_paths), null);
  perform public.log_gym(v_user.gym_id, v_user.user_id, 'ticket_created',
    '#' || v_ticket.ticket_number || ' ' || v_title);
  return v_ticket.ticket_id;
end
$$;

-- A gym comment. Answering a ticket that waits for the gym, or one marked
-- resolved, opens it again.
create or replace function public.comment_ticket(p_ticket_id uuid, p_body text, p_attachment_paths text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   public.app_user;
  v_ticket public.support_ticket;
  v_body   text := trim(coalesce(p_body, ''));
  v_paths  text[];
  v_gym    text;
begin
  v_user := public.require_gym_reader(array['owner', 'staff']);
  select * into v_ticket from public.support_ticket t
  where t.ticket_id = p_ticket_id and t.gym_id = v_user.gym_id for update;
  if not found then
    raise exception 'ticket_not_found';
  end if;
  if v_ticket.status = 'closed' then
    raise exception 'ticket_closed';
  end if;
  v_paths := public.check_support_paths(v_user.gym_id, p_attachment_paths);
  if (v_body = '' and cardinality(v_paths) = 0) or char_length(v_body) > 2000 then
    raise exception 'bad_text';
  end if;
  if (select count(*) from public.ticket_event e
      where e.ticket_id = p_ticket_id and e.kind = 'comment' and e.actor_role = 'gym'
        and e.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'too_many_comments';
  end if;

  perform public.add_ticket_event(v_ticket, v_user.user_id, 'gym', 'comment', null, null, v_body, v_paths);
  if v_ticket.status in ('waiting_owner', 'resolved') then
    update public.support_ticket t set status = 'open', resolved_at = null where t.ticket_id = p_ticket_id;
    perform public.add_ticket_event(v_ticket, v_user.user_id, 'gym', 'status', v_ticket.status, 'open', '', '{}');
  end if;
  select g.gym_name into v_gym from public.gym g where g.gym_id = v_user.gym_id;
  perform public.notify_admins('ticket', v_gym || ' replied on ticket #' || v_ticket.ticket_number,
    left(v_body, 120), '/admin/tickets/' || p_ticket_id);
end
$$;

-- "Solved, thanks": the owner closes their own ticket (staff cannot).
create or replace function public.owner_close_ticket(p_ticket_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   public.app_user;
  v_ticket public.support_ticket;
  v_gym    text;
begin
  v_user := public.require_gym_reader(array['owner']);
  select * into v_ticket from public.support_ticket t
  where t.ticket_id = p_ticket_id and t.gym_id = v_user.gym_id for update;
  if not found then
    raise exception 'ticket_not_found';
  end if;
  if v_ticket.status = 'closed' then
    return;
  end if;
  update public.support_ticket t set status = 'closed', closed_at = now() where t.ticket_id = p_ticket_id;
  perform public.add_ticket_event(v_ticket, v_user.user_id, 'gym', 'status', v_ticket.status, 'closed',
    'Solved, thanks', '{}');
  perform public.log_gym(v_user.gym_id, v_user.user_id, 'ticket_closed',
    '#' || v_ticket.ticket_number || ' ' || v_ticket.title);
  select g.gym_name into v_gym from public.gym g where g.gym_id = v_user.gym_id;
  perform public.notify_admins('ticket', v_gym || ' closed ticket #' || v_ticket.ticket_number,
    v_ticket.title, '/admin/tickets/' || p_ticket_id);
end
$$;

-- ---------- Platform admin ----------

create or replace function public.admin_ticket(p_ticket_id uuid)
returns public.support_ticket
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.support_ticket;
begin
  select * into v_ticket from public.support_ticket t where t.ticket_id = p_ticket_id for update;
  if not found then
    raise exception 'ticket_not_found';
  end if;
  return v_ticket;
end
$$;

create or replace function public.admin_comment_ticket(p_ticket_id uuid, p_body text, p_attachment_paths text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin  public.app_user;
  v_ticket public.support_ticket;
  v_body   text := trim(coalesce(p_body, ''));
  v_paths  text[];
begin
  v_admin := public.require_admin();
  v_ticket := public.admin_ticket(p_ticket_id);
  v_paths := public.check_support_paths(v_ticket.gym_id, p_attachment_paths);
  if (v_body = '' and cardinality(v_paths) = 0) or char_length(v_body) > 2000 then
    raise exception 'bad_text';
  end if;
  perform public.add_ticket_event(v_ticket, v_admin.user_id, 'admin', 'comment', null, null, v_body, v_paths);
  perform public.notify_gym(v_ticket.gym_id, true, 'ticket',
    'FitTap replied on ticket #' || v_ticket.ticket_number, left(v_body, 120),
    '/support/tickets/' || p_ticket_id);
end
$$;

-- Any status; reopening a closed ticket is allowed.
create or replace function public.admin_set_ticket_status(p_ticket_id uuid, p_status text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin  public.app_user;
  v_ticket public.support_ticket;
  v_label  text;
begin
  v_admin := public.require_admin();
  if p_status not in ('open', 'in_progress', 'waiting_owner', 'resolved', 'closed') then
    raise exception 'bad_ticket_status';
  end if;
  v_ticket := public.admin_ticket(p_ticket_id);
  if v_ticket.status = p_status then
    return;
  end if;
  update public.support_ticket t
  set status = p_status,
      resolved_at = case when p_status = 'resolved' then now() else null end,
      closed_at = case when p_status = 'closed' then now() else null end
  where t.ticket_id = p_ticket_id;
  perform public.add_ticket_event(v_ticket, v_admin.user_id, 'admin', 'status', v_ticket.status, p_status,
    left(trim(coalesce(p_note, '')), 2000), '{}');
  perform public.log_admin('ticket_status_changed', v_ticket.gym_id,
    '#' || v_ticket.ticket_number || ' ' || v_ticket.status || ' -> ' || p_status);
  v_label := case p_status when 'open' then 'open again' when 'in_progress' then 'in progress'
                           when 'waiting_owner' then 'waiting for you' else p_status end;
  perform public.notify_gym(v_ticket.gym_id, true, 'ticket',
    'Ticket #' || v_ticket.ticket_number || ' is ' || v_label, v_ticket.title,
    '/support/tickets/' || p_ticket_id);
end
$$;

create or replace function public.admin_set_ticket_severity(p_ticket_id uuid, p_severity text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin  public.app_user;
  v_ticket public.support_ticket;
begin
  v_admin := public.require_admin();
  if p_severity not in ('critical', 'high', 'medium', 'low') then
    raise exception 'bad_severity';
  end if;
  v_ticket := public.admin_ticket(p_ticket_id);
  if v_ticket.severity = p_severity then
    return;
  end if;
  update public.support_ticket t set severity = p_severity where t.ticket_id = p_ticket_id;
  perform public.add_ticket_event(v_ticket, v_admin.user_id, 'admin', 'severity', v_ticket.severity, p_severity, '', '{}');
end
$$;

create or replace function public.admin_mark_spare_sent(p_ticket_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin  public.app_user;
  v_ticket public.support_ticket;
  v_note   text := left(trim(coalesce(p_note, '')), 500);
begin
  v_admin := public.require_admin();
  v_ticket := public.admin_ticket(p_ticket_id);
  update public.support_ticket t
  set spare_sent_at = now(), status = case when t.status = 'open' then 'in_progress' else t.status end
  where t.ticket_id = p_ticket_id;
  perform public.add_ticket_event(v_ticket, v_admin.user_id, 'admin', 'spare_sent', null, null, v_note, '{}');
  perform public.log_admin('spare_scanner_sent', v_ticket.gym_id,
    '#' || v_ticket.ticket_number || coalesce(nullif(': ' || v_note, ': '), ''));
  perform public.notify_gym(v_ticket.gym_id, true, 'ticket',
    'A spare scanner is on its way (ticket #' || v_ticket.ticket_number || ')',
    coalesce(nullif(v_note, ''), 'FitTap sent a spare scanner.'), '/support/tickets/' || p_ticket_id);
end
$$;

-- ---------- Scheduled ----------

-- Every 10 minutes: automatic tickets for scanners offline > 30 minutes
-- (6 AM to 10 PM Manila, one per outage), "back online" events, and closing
-- tickets resolved 7 days ago.
create or replace function public.support_ticket_jobs()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scanner public.scanner;
  v_ticket  public.support_ticket;
  v_hour    integer := extract(hour from now() at time zone 'Asia/Manila');
begin
  if v_hour >= 6 and v_hour < 22 then
    for v_scanner in
      select s.* from public.scanner s
      join public.gym g on g.gym_id = s.gym_id
      where s.status = 'active' and s.hardware_status = 'at_gym' and g.status <> 'suspended'
        and s.last_seen_at is not null
        and s.last_seen_at < now() - interval '30 minutes'
        and coalesce(s.firmware_version, '') >= '1.4'   -- only scanners that send heartbeats
        and not exists (select 1 from public.support_ticket t
                        where t.scanner_id = s.scanner_id and t.outage_since = s.last_seen_at)
    loop
      v_ticket := public.insert_ticket(v_scanner.gym_id, null, 'scanner_offline', 'high',
        left(v_scanner.scanner_name || ' scanner offline', 80),
        'Opened automatically: the scanner has not reported in for more than 30 minutes during gym hours.',
        v_scanner, '{}', v_scanner.last_seen_at);
      perform public.notify_gym(v_scanner.gym_id, true, 'ticket',
        'Ticket #' || v_ticket.ticket_number || ': ' || v_scanner.scanner_name || ' scanner offline',
        'FitTap opened a ticket for you. Check its power and Wi-Fi; check members in by hand meanwhile.',
        '/support/tickets/' || v_ticket.ticket_id);
    end loop;
  end if;

  -- The scanner of an automatic ticket reported in again.
  for v_ticket in
    select t.* from public.support_ticket t
    join public.scanner s on s.scanner_id = t.scanner_id
    where t.outage_since is not null and t.back_online_at is null and s.last_seen_at > t.outage_since
  loop
    update public.support_ticket t
    set back_online_at = (select s.last_seen_at from public.scanner s where s.scanner_id = v_ticket.scanner_id)
    where t.ticket_id = v_ticket.ticket_id;
    perform public.add_ticket_event(v_ticket, null, 'system', 'back_online', null,
      (select s.last_seen_at from public.scanner s where s.scanner_id = v_ticket.scanner_id)::text, '', '{}');
  end loop;

  -- Resolved 7 days ago with no reply: close.
  for v_ticket in
    select t.* from public.support_ticket t
    where t.status = 'resolved' and t.resolved_at < now() - interval '7 days'
  loop
    update public.support_ticket t set status = 'closed', closed_at = now() where t.ticket_id = v_ticket.ticket_id;
    perform public.add_ticket_event(v_ticket, null, 'system', 'status', 'resolved', 'closed',
      'Closed automatically after 7 days in Resolved.', '{}');
  end loop;
end
$$;

-- Daily: retention (decided 2026-12-14). Photos 1 year after closing go on
-- the #30 cleanup list; tickets 2 years after closing are deleted.
create or replace function public.support_retention()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
begin
  for v_row in
    select t.ticket_id, unnest(t.attachment_paths) as path from public.support_ticket t
    where t.status = 'closed' and t.closed_at < now() - interval '1 year' and cardinality(t.attachment_paths) > 0
    union all
    select e.ticket_id, unnest(e.attachment_paths) from public.ticket_event e
    join public.support_ticket t on t.ticket_id = e.ticket_id
    where t.status = 'closed' and t.closed_at < now() - interval '1 year' and cardinality(e.attachment_paths) > 0
  loop
    perform public.queue_file_removal('support-attachments', v_row.path, 'support photo 1 year after closing');
  end loop;
  update public.support_ticket t set attachment_paths = '{}'
  where t.status = 'closed' and t.closed_at < now() - interval '1 year' and cardinality(t.attachment_paths) > 0;
  update public.ticket_event e set attachment_paths = '{}'
  from public.support_ticket t
  where t.ticket_id = e.ticket_id and t.status = 'closed' and t.closed_at < now() - interval '1 year'
    and cardinality(e.attachment_paths) > 0;

  delete from public.support_ticket t where t.status = 'closed' and t.closed_at < now() - interval '2 years';
end
$$;

-- Same as 20261210070000, plus support photos nothing points to anymore.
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
      or (o.bucket_id = 'support-attachments'
        and not exists (select 1 from public.support_ticket t where o.name = any (t.attachment_paths))
        and not exists (select 1 from public.ticket_event e where o.name = any (e.attachment_paths)))
    )
  on conflict (bucket, path) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end
$$;

-- ---------- Access ----------

revoke all on function
  public.check_support_paths(uuid, text[]),
  public.add_ticket_event(public.support_ticket, uuid, text, text, text, text, text, text[]),
  public.ticket_severity_label(text),
  public.scanner_snapshot(public.scanner),
  public.insert_ticket(uuid, uuid, text, text, text, text, public.scanner, text[], timestamptz),
  public.create_ticket(text, text, text, text, uuid, text[]),
  public.comment_ticket(uuid, text, text[]),
  public.owner_close_ticket(uuid),
  public.admin_ticket(uuid),
  public.admin_comment_ticket(uuid, text, text[]),
  public.admin_set_ticket_status(uuid, text, text),
  public.admin_set_ticket_severity(uuid, text),
  public.admin_mark_spare_sent(uuid, text),
  public.support_ticket_jobs(),
  public.support_retention(),
  public.queue_orphan_files()
from public, anon, authenticated, service_role;

grant execute on function
  public.create_ticket(text, text, text, text, uuid, text[]),
  public.comment_ticket(uuid, text, text[]),
  public.owner_close_ticket(uuid),
  public.admin_comment_ticket(uuid, text, text[]),
  public.admin_set_ticket_status(uuid, text, text),
  public.admin_set_ticket_severity(uuid, text),
  public.admin_mark_spare_sent(uuid, text)
to authenticated;

select cron.schedule('fittap-support-tickets', '*/10 * * * *', $$select public.support_ticket_jobs()$$);
-- 19:30 UTC = 3:30 AM Manila, before the storage cleanup at 19:00 UTC the next day.
select cron.schedule('fittap-support-retention', '30 19 * * *', $$select public.support_retention()$$);
