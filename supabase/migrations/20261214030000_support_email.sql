-- =====================================================================
-- FitTap: email notifications to the platform admin (#39). Plan and
-- decisions: docs/roadmap.md "Support chat, repair tickets, email".
--
-- - email_outbox: the queue AND the log (throttling, debugging). Rows are
--   only ever made by the database: new tickets, gym replies / closing,
--   chat digests (#37, at most one email per conversation every 10 min),
--   test emails. Admin actions never queue email, so emails cannot loop.
-- - Every minute pg_cron calls the send-email Edge Function (through
--   pg_net, project URL in Vault as for storage-cleanup). It claims due
--   rows, sends them through Resend and reports back. Retries after 1, 5,
--   15 and 60 minutes, then "failed" (bell for the admin).
-- - At most 90 emails a day (Resend free tier: 100/day), then one
--   "more is waiting" notice; the rest stays queued for the next day.
-- - No member data and no attachments in emails: subject, gym, owner,
--   category/severity, the first 300 characters and a link to /admin.
-- - Where: notify_setting.notify_email (Admin > Settings); empty = no
--   emails (queued ones are skipped); notify_paused = hold them. NOT in
--   platform_setting: every signed-in user can read that table, and the
--   admin's private address must not be visible to them.
-- =====================================================================

create table public.notify_setting (
  id            boolean primary key default true check (id),   -- a single row
  notify_email  text not null default '',
  notify_paused boolean not null default false,
  updated_at    timestamptz not null default now()
);
insert into public.notify_setting (id) values (true);
alter table public.notify_setting enable row level security;
create policy notify_setting_admin_read on public.notify_setting for select to authenticated
  using ((select public.is_platform_admin()));
revoke all on public.notify_setting from anon, authenticated;
grant select on public.notify_setting to authenticated;

create table public.email_outbox (
  email_id      bigint generated always as identity primary key,
  kind          text not null check (kind in ('ticket_new', 'ticket_owner_update', 'chat_digest', 'cap_notice', 'test')),
  gym_id        uuid references public.gym (gym_id) on delete cascade,
  ticket_id     uuid references public.support_ticket (ticket_id) on delete set null,
  message_count integer not null default 1,      -- chat digests: messages grouped
  last_event_at timestamptz not null default clock_timestamp(),
  subject       text not null,
  body_text     text not null,
  link          text not null default '/admin',   -- a page of the website
  send_after    timestamptz not null default now(),
  status        text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts      integer not null default 0,
  last_error    text,
  provider_id   text,
  created_at    timestamptz not null default now(),
  sent_at       timestamptz
);
create index email_outbox_due on public.email_outbox (status, send_after);

alter table public.email_outbox enable row level security;
create policy email_outbox_admin_read on public.email_outbox for select to authenticated
  using ((select public.is_platform_admin()));
revoke all on public.email_outbox from anon, authenticated;
grant select on public.email_outbox to authenticated;

-- ---------- Queueing (internal) ----------

create or replace function public.email_gym_line(p_gym_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select 'Gym: ' || g.gym_name || coalesce(E'\nOwner: ' || (
    select u.display_name from public.app_user u
    where u.gym_id = g.gym_id and u.role = 'owner' and u.is_active order by u.invited_at limit 1), '')
  from public.gym g where g.gym_id = p_gym_id
$$;

-- New ticket: email at once.
create or replace function public.email_on_ticket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym text;
begin
  select g.gym_name into v_gym from public.gym g where g.gym_id = new.gym_id;
  insert into public.email_outbox (kind, gym_id, ticket_id, subject, body_text, link)
  values ('ticket_new', new.gym_id, new.ticket_id,
    left('[' || public.ticket_severity_label(new.severity) || '] ' || v_gym || ' - ' || new.title, 200),
    public.email_gym_line(new.gym_id)
      || E'\nTicket #' || new.ticket_number || ': ' || new.title
      || E'\nCategory: ' || replace(new.category, '_', ' ') || ' · Severity: ' || new.severity
      || case when new.created_by is null then E'\nOpened automatically (scanner offline over 30 minutes).' else '' end
      || case when new.scanner_snapshot is not null then
           E'\nScanner: ' || (new.scanner_snapshot ->> 'scanner_name')
           || case when (new.scanner_snapshot ->> 'online')::boolean then ' (online)'
                   else ' (offline' || coalesce(' ' || (new.scanner_snapshot ->> 'offline_minutes') || ' min', '') || ')' end
           || ', firmware ' || coalesce(new.scanner_snapshot ->> 'firmware_version', 'unknown')
         else '' end
      || case when new.description <> '' then E'\n\n' || left(new.description, 300)
              || case when char_length(new.description) > 300 then '…' else '' end else '' end
      || case when cardinality(new.attachment_paths) > 0
              then E'\n\n(' || cardinality(new.attachment_paths) || ' photo(s): see the website)' else '' end,
    '/admin/tickets/' || new.ticket_id);
  return new;
end
$$;

-- A gym reply, or the owner closing: email at once. (Admin and automatic
-- events never email.)
create or replace function public.email_on_ticket_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.support_ticket;
  v_gym    text;
begin
  if new.actor_role <> 'gym' or not (new.kind = 'comment' or (new.kind = 'status' and new.to_value = 'closed')) then
    return new;
  end if;
  select * into v_ticket from public.support_ticket t where t.ticket_id = new.ticket_id;
  select g.gym_name into v_gym from public.gym g where g.gym_id = new.gym_id;
  insert into public.email_outbox (kind, gym_id, ticket_id, subject, body_text, link)
  values ('ticket_owner_update', new.gym_id, new.ticket_id,
    left(case when new.kind = 'status' then 'Closed by ' || v_gym || ': ' else 'Reply from ' || v_gym || ': ' end
         || '#' || v_ticket.ticket_number || ' ' || v_ticket.title, 200),
    public.email_gym_line(new.gym_id)
      || E'\nTicket #' || v_ticket.ticket_number || ': ' || v_ticket.title
      || ' · Severity: ' || v_ticket.severity || ' · Status: ' || replace(v_ticket.status, '_', ' ')
      || E'\n\n' || case when new.kind = 'status' then 'The owner closed the ticket ("Solved, thanks").'
                         else left(new.body, 300) || case when char_length(new.body) > 300 then '…' else '' end end
      || case when cardinality(new.attachment_paths) > 0
              then E'\n\n(' || cardinality(new.attachment_paths) || ' photo(s): see the website)' else '' end,
    '/admin/tickets/' || new.ticket_id);
  return new;
end
$$;

create trigger email_on_ticket after insert on public.support_ticket
  for each row execute function public.email_on_ticket();
create trigger email_on_ticket_event after insert on public.ticket_event
  for each row execute function public.email_on_ticket_event();

-- Chat (#37): one email per conversation at most every 10 minutes; messages
-- arriving meanwhile are counted into the waiting email.
create or replace function public.queue_chat_digest(p_gym_id uuid, p_preview text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pending public.email_outbox;
  v_last    timestamptz;
  v_gym     text;
begin
  select g.gym_name into v_gym from public.gym g where g.gym_id = p_gym_id;
  select * into v_pending from public.email_outbox e
  where e.kind = 'chat_digest' and e.gym_id = p_gym_id and e.status = 'pending'
  for update;
  if found then
    update public.email_outbox e
    set message_count = e.message_count + 1,
        last_event_at = clock_timestamp(),
        subject = left('New message from ' || v_gym || ' (' || (e.message_count + 1) || ' messages)', 200),
        body_text = public.email_gym_line(p_gym_id) || E'\n' || (e.message_count + 1)
                    || E' new messages. Latest:\n\n' || left(p_preview, 300)
    where e.email_id = v_pending.email_id;
    return;
  end if;
  select max(e.sent_at) into v_last from public.email_outbox e
  where e.kind = 'chat_digest' and e.gym_id = p_gym_id and e.status = 'sent';
  insert into public.email_outbox (kind, gym_id, subject, body_text, link, send_after)
  values ('chat_digest', p_gym_id,
    left('New message from ' || v_gym || ' (1 message)', 200),
    public.email_gym_line(p_gym_id) || E'\n1 new message:\n\n' || left(p_preview, 300),
    '/admin/support/' || p_gym_id,
    greatest(now(), coalesce(v_last + interval '10 minutes', now())));
end
$$;

-- ---------- Sending (called by the send-email Edge Function) ----------

-- Takes up to p_limit due emails (marked "sending") with the address to use.
create or replace function public.claim_due_emails(p_limit integer)
returns table (email_id bigint, to_email text, subject text, body_text text, link text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_setting public.notify_setting;
  v_sent    integer;
  v_room    integer;
begin
  -- A send that never reported back (function crashed): try it again.
  -- sent_at holds the time it was claimed (not send_after: an email that
  -- waited long would be claimed twice).
  update public.email_outbox e set status = 'pending', sent_at = null
  where e.status = 'sending' and e.sent_at < now() - interval '10 minutes';

  select * into v_setting from public.notify_setting s where s.id;
  if coalesce(v_setting.notify_email, '') = '' then
    update public.email_outbox e set status = 'skipped', last_error = 'no notify_email set'
    where e.status = 'pending' and e.send_after <= now();
    return;
  end if;
  if v_setting.notify_paused then
    return;
  end if;

  -- Chat digests whose messages the admin already read on the website.
  perform public.skip_read_chat_digests();

  select count(*) into v_sent from public.email_outbox e
  where e.status in ('sent', 'sending')
    and (e.sent_at at time zone 'Asia/Manila')::date = public.manila_today();
  v_room := least(p_limit, 90 - v_sent);
  if v_room <= 0 then
    -- Over the daily cap: one notice (allowed past the cap), the rest waits.
    if not exists (select 1 from public.email_outbox e
                   where e.kind = 'cap_notice' and (e.created_at at time zone 'Asia/Manila')::date = public.manila_today()) then
      insert into public.email_outbox (kind, subject, body_text, link)
      values ('cap_notice', 'FitTap: more support activity is waiting',
              'The daily email limit (90) was reached. More tickets or messages are waiting on the website; the rest is emailed tomorrow.',
              '/admin/tickets');
    end if;
    v_room := 0;
  end if;

  return query
  with due as (
    select e.email_id from public.email_outbox e
    where e.status = 'pending' and e.send_after <= now()
      and (v_room > 0 or e.kind = 'cap_notice')
    order by e.send_after
    limit greatest(v_room, 1)
    for update skip locked
  )
  update public.email_outbox e
  set status = 'sending', attempts = e.attempts + 1, sent_at = now()
  from due where e.email_id = due.email_id
  returning e.email_id, v_setting.notify_email, e.subject, e.body_text, e.link;
end
$$;

-- Replaced in the #37 chat migration (needs the conversation table).
create or replace function public.skip_read_chat_digests()
returns void
language sql
security definer
set search_path = ''
as $$ select $$;

-- The Edge Function reports each result. Retries after 1, 5, 15, 60 minutes.
create or replace function public.finish_email(p_email_id bigint, p_ok boolean, p_provider_id text,
                                               p_error text, p_retry boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email public.email_outbox;
begin
  select * into v_email from public.email_outbox e where e.email_id = p_email_id for update;
  if not found then
    return;
  end if;
  if p_ok then
    update public.email_outbox e set status = 'sent', sent_at = now(), provider_id = left(p_provider_id, 100),
                                     last_error = null
    where e.email_id = p_email_id;
  elsif p_retry and v_email.attempts < 5 then
    update public.email_outbox e
    set status = 'pending', sent_at = null, last_error = left(p_error, 500),
        send_after = now() + (array[interval '1 minute', interval '5 minutes', interval '15 minutes',
                                    interval '60 minutes'])[least(v_email.attempts, 4)]
    where e.email_id = p_email_id;
  else
    update public.email_outbox e set status = 'failed', sent_at = null, last_error = left(p_error, 500)
    where e.email_id = p_email_id;
    perform public.notify_admins('email_failed', 'An email could not be sent',
      left(v_email.subject, 120) || ': ' || left(coalesce(p_error, ''), 120), '/admin/settings');
  end if;
end
$$;

-- Every minute: ask the Edge Function to send, only when something is due.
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
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := '{}'::jsonb);
end
$$;

-- ---------- Admin settings ----------

create or replace function public.admin_set_notify_email(p_email text, p_paused boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin public.app_user;
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  v_admin := public.require_admin();
  if v_email <> '' and v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'email_invalid';
  end if;
  insert into public.notify_setting (id) values (true) on conflict (id) do nothing;
  update public.notify_setting s
  set notify_email = left(v_email, 120), notify_paused = coalesce(p_paused, false), updated_at = now()
  where s.id;
  perform public.log_admin('notify_email_changed', null,
    case when v_email = '' then 'Email notifications off' else 'Email notifications to ' || v_email end
    || case when p_paused then ' (paused)' else '' end);
end
$$;

create or replace function public.admin_send_test_email()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin public.app_user;
begin
  v_admin := public.require_admin();
  if (select count(*) from public.email_outbox e where e.kind = 'test' and e.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too_many_messages';
  end if;
  insert into public.email_outbox (kind, subject, body_text, link)
  values ('test', 'FitTap test email', 'Email notifications work. New tickets and support messages will arrive here.', '/admin/settings');
end
$$;

-- ---------- Access ----------

revoke all on function
  public.email_gym_line(uuid),
  public.email_on_ticket(),
  public.email_on_ticket_event(),
  public.queue_chat_digest(uuid, text),
  public.claim_due_emails(integer),
  public.skip_read_chat_digests(),
  public.finish_email(bigint, boolean, text, text, boolean),
  public.run_email_queue(),
  public.admin_set_notify_email(text, boolean),
  public.admin_send_test_email()
from public, anon, authenticated, service_role;

grant execute on function
  public.admin_set_notify_email(text, boolean),
  public.admin_send_test_email()
to authenticated;

grant execute on function
  public.claim_due_emails(integer),
  public.finish_email(bigint, boolean, text, text, boolean)
to service_role;

select cron.schedule('fittap-send-email', '* * * * *', $$select public.run_email_queue()$$);
