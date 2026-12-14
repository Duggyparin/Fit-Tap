-- =====================================================================
-- FitTap: support chat between a gym and the platform admin (#37). Plan
-- and decisions: docs/roadmap.md "Support chat, repair tickets, email".
--
-- - One conversation per gym, shared by its owner and staff. Read state is
--   per side (gym / admin), not per person.
-- - Suspended gyms can still write (they may need it for billing).
-- - At most 30 messages an hour per gym, 3 photos per message.
-- - Bell: only for the first unread message, so a burst is one bell. Email
--   to the admin: the 10-minute digest of #39, skipped when the admin
--   already read the messages. Admin messages never queue an email.
-- - Retention: photos 1 year after sending, messages 2 years.
-- =====================================================================

create table public.support_conversation (
  gym_id               uuid primary key references public.gym (gym_id) on delete cascade,
  created_at           timestamptz not null default now(),
  last_message_at      timestamptz not null default now(),
  last_message_preview text not null default '',
  gym_read_at          timestamptz,
  admin_read_at        timestamptz
);

create table public.support_message (
  message_id       uuid primary key default gen_random_uuid(),
  gym_id           uuid not null references public.support_conversation (gym_id) on delete cascade,
  sender_id        uuid references public.app_user (user_id) on delete set null,
  sender_role      text not null check (sender_role in ('gym', 'admin')),
  body             text not null default '' check (char_length(body) <= 2000),
  attachment_paths text[] not null default '{}',
  created_at       timestamptz not null default clock_timestamp()
);
create index support_message_gym on public.support_message (gym_id, created_at desc);

alter table public.support_conversation enable row level security;
alter table public.support_message enable row level security;
create policy support_conversation_read on public.support_conversation for select to authenticated
  using (gym_id = (select public.my_gym_id()) or (select public.is_platform_admin()));
create policy support_message_read on public.support_message for select to authenticated
  using (gym_id = (select public.my_gym_id()) or (select public.is_platform_admin()));
revoke all on public.support_conversation, public.support_message from anon, authenticated;
grant select on public.support_conversation, public.support_message to authenticated;

-- ---------- Internal ----------

-- Saves a message. Returns true when the other side had nothing unread
-- before it (= ring their bell).
create or replace function public.add_support_message(
  p_gym_id uuid, p_sender uuid, p_role text, p_body text, p_paths text[]
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv  public.support_conversation;
  v_body  text := trim(coalesce(p_body, ''));
  v_paths text[] := public.check_support_paths(p_gym_id, p_paths);
  v_first boolean;
begin
  if (v_body = '' and cardinality(v_paths) = 0) or char_length(v_body) > 2000 then
    raise exception 'bad_text';
  end if;
  insert into public.support_conversation (gym_id) values (p_gym_id) on conflict (gym_id) do nothing;
  select * into v_conv from public.support_conversation c where c.gym_id = p_gym_id for update;

  v_first := not exists (
    select 1 from public.support_message m
    where m.gym_id = p_gym_id and m.sender_role = p_role
      and m.created_at > coalesce(case when p_role = 'gym' then v_conv.admin_read_at else v_conv.gym_read_at end,
                                  '-infinity'::timestamptz));

  insert into public.support_message (gym_id, sender_id, sender_role, body, attachment_paths)
  values (p_gym_id, p_sender, p_role, v_body, v_paths);
  -- Writing means having read what came before.
  update public.support_conversation c
  set last_message_at = clock_timestamp(),
      last_message_preview = case when v_body = '' then '(photo)' else left(v_body, 120) end,
      gym_read_at = case when p_role = 'gym' then clock_timestamp() else c.gym_read_at end,
      admin_read_at = case when p_role = 'admin' then clock_timestamp() else c.admin_read_at end
  where c.gym_id = p_gym_id;
  return v_first;
end
$$;

-- Replaces the empty version of 20261214030000: a digest whose messages the
-- admin already read on the website is not emailed.
create or replace function public.skip_read_chat_digests()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.email_outbox e
  set status = 'skipped', last_error = 'already read on the website'
  from public.support_conversation c
  where e.kind = 'chat_digest' and e.status = 'pending'
    and c.gym_id = e.gym_id and c.admin_read_at >= e.last_event_at
$$;

-- ---------- Owner and staff ----------

create or replace function public.send_support_message(p_body text, p_attachment_paths text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    public.app_user;
  v_gym     text;
  v_first   boolean;
  v_preview text := coalesce(nullif(trim(coalesce(p_body, '')), ''), '(photo: see the website)');
begin
  v_user := public.require_gym_reader(array['owner', 'staff']);   -- also while suspended
  -- The gym row is locked so a burst cannot slip past the limit.
  select g.gym_name into v_gym from public.gym g where g.gym_id = v_user.gym_id for update;
  if (select count(*) from public.support_message m
      where m.gym_id = v_user.gym_id and m.sender_role = 'gym'
        and m.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'too_many_messages';
  end if;
  v_first := public.add_support_message(v_user.gym_id, v_user.user_id, 'gym', p_body, p_attachment_paths);
  if v_first then
    perform public.notify_admins('support_chat', 'New message from ' || v_gym, left(v_preview, 120),
      '/admin/support/' || v_user.gym_id);
  end if;
  perform public.skip_read_chat_digests();   -- do not count messages already read
  perform public.queue_chat_digest(v_user.gym_id, v_preview);
end
$$;

create or replace function public.mark_support_read()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user public.app_user;
begin
  v_user := public.require_gym_reader(array['owner', 'staff']);
  update public.support_conversation c set gym_read_at = clock_timestamp() where c.gym_id = v_user.gym_id;
end
$$;

-- ---------- Platform admin ----------

create or replace function public.admin_send_support_message(p_gym_id uuid, p_body text, p_attachment_paths text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin public.app_user;
begin
  v_admin := public.require_admin();
  if not exists (select 1 from public.gym g where g.gym_id = p_gym_id) then
    raise exception 'gym_not_found';
  end if;
  if public.add_support_message(p_gym_id, v_admin.user_id, 'admin', p_body, p_attachment_paths) then
    perform public.notify_gym(p_gym_id, true, 'support_chat', 'New message from FitTap',
      left(coalesce(nullif(trim(coalesce(p_body, '')), ''), 'Sent a photo.'), 120), '/support?tab=chat');
  end if;
end
$$;

create or replace function public.admin_mark_support_read(p_gym_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  update public.support_conversation c set admin_read_at = clock_timestamp() where c.gym_id = p_gym_id;
end
$$;

-- ---------- Retention (same as 20261214020000, plus chat messages) ----------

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
    union all
    select m.message_id, unnest(m.attachment_paths) from public.support_message m
    where m.created_at < now() - interval '1 year' and cardinality(m.attachment_paths) > 0
  loop
    perform public.queue_file_removal('support-attachments', v_row.path, 'support photo older than its 1 year');
  end loop;
  update public.support_ticket t set attachment_paths = '{}'
  where t.status = 'closed' and t.closed_at < now() - interval '1 year' and cardinality(t.attachment_paths) > 0;
  update public.ticket_event e set attachment_paths = '{}'
  from public.support_ticket t
  where t.ticket_id = e.ticket_id and t.status = 'closed' and t.closed_at < now() - interval '1 year'
    and cardinality(e.attachment_paths) > 0;

  -- A photo-only message has nothing left once its photo is gone.
  delete from public.support_message m
  where m.created_at < now() - interval '1 year' and cardinality(m.attachment_paths) > 0 and m.body = '';
  update public.support_message m set attachment_paths = '{}'
  where m.created_at < now() - interval '1 year' and cardinality(m.attachment_paths) > 0;

  delete from public.support_ticket t where t.status = 'closed' and t.closed_at < now() - interval '2 years';
  delete from public.support_message m where m.created_at < now() - interval '2 years';
  delete from public.support_conversation c where c.last_message_at < now() - interval '2 years';
  -- The email log repeats the start of tickets and messages.
  delete from public.email_outbox e where e.created_at < now() - interval '90 days' and e.status <> 'pending';
end
$$;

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
  public.add_support_message(uuid, uuid, text, text, text[]),
  public.skip_read_chat_digests(),
  public.send_support_message(text, text[]),
  public.mark_support_read(),
  public.admin_send_support_message(uuid, text, text[]),
  public.admin_mark_support_read(uuid),
  public.support_retention(),
  public.queue_orphan_files()
from public, anon, authenticated, service_role;

grant execute on function
  public.send_support_message(text, text[]),
  public.mark_support_read(),
  public.admin_send_support_message(uuid, text, text[]),
  public.admin_mark_support_read(uuid)
to authenticated;
