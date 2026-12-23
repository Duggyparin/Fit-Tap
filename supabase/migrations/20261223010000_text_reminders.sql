-- =====================================================================
-- FitTap: "Text member" with consent (roadmap #14 phase 1 update, 2026-12-23).
--
-- The Text button opens the owner's or staff member's own SMS app with a
-- ready message; FitTap sends nothing itself. New here:
--   - the member's consent to text reminders (off until ticked);
--   - the gym's message template (null = the default text);
--   - record_reminder refuses members who did not agree.
-- Each tap is still recorded in renewal_reminder (who, when, which member),
-- never the message text.
-- =====================================================================

-- ---------- Consent ----------

alter table public.member add column text_consent_at timestamptz;  -- null = no

-- Anonymizing a member also removes the consent (the number is gone anyway).
create or replace function public.clear_text_consent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.anonymized_at is not null then
    new.text_consent_at := null;
  end if;
  return new;
end
$$;

create trigger member_clear_text_consent before update on public.member
  for each row execute function public.clear_text_consent();

-- ---------- Message template ----------

alter table public.gym add column text_template text
  check (text_template is null or length(text_template) between 1 and 300);

-- ---------- Register member: same as 20261126000000, plus the consent ----------
-- The new argument has a default, so the website before this change keeps
-- working.

drop function public.register_member(text, text, text, text, text, uuid, text, text);

create function public.register_member(
  p_full_name       text,
  p_phone           text,
  p_email           text,
  p_photo_path      text,
  p_consent_version text,
  p_plan_id         uuid,
  p_method          text,
  p_reference_no    text,
  p_text_consent    boolean default false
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

  insert into public.payment (gym_id, membership_id, amount_centavos, method, reference_no, recorded_by)
  values (v_user.gym_id, v_ms_id, v_plan.price_centavos, p_method,
          case when p_method in ('gcash', 'maya') then nullif(trim(p_reference_no), '') end,
          v_user.user_id);

  return v_member_id;
end
$$;

-- ---------- Change the consent later (owner or staff) ----------

create or replace function public.set_text_consent(p_member_id uuid, p_agree boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   public.app_user;
  v_member public.member;
begin
  v_user := public.require_gym_writer(array['owner', 'staff']);

  select * into v_member from public.member m
  where m.member_id = p_member_id and m.gym_id = v_user.gym_id
    and m.status = 'active' and m.anonymized_at is null
  for update;
  if not found then
    raise exception 'member_not_found';
  end if;
  if coalesce(p_agree, false) = (v_member.text_consent_at is not null) then
    return;                                      -- nothing changes
  end if;

  update public.member m
  set text_consent_at = case when coalesce(p_agree, false) then now() end
  where m.member_id = p_member_id;

  -- The member number only, never the name or number.
  perform public.log_gym(v_user.gym_id, v_user.user_id,
    case when coalesce(p_agree, false) then 'text_consent_on' else 'text_consent_off' end,
    'Member #' || v_member.member_number);
end
$$;

-- ---------- The message template (owner only) ----------

-- Empty = the default text. Must keep <first name>, <gym name> and <date>.
create or replace function public.save_text_template(p_template text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user     public.app_user;
  v_template text := nullif(trim(coalesce(p_template, '')), '');
begin
  v_user := public.require_gym_writer(array['owner']);
  if v_template is not null then
    if length(v_template) > 300 then
      raise exception 'template_too_long';
    end if;
    if position('<first name>' in v_template) = 0
       or position('<gym name>' in v_template) = 0
       or position('<date>' in v_template) = 0 then
      raise exception 'template_placeholders';
    end if;
  end if;

  update public.gym g set text_template = v_template where g.gym_id = v_user.gym_id;
  perform public.log_gym(v_user.gym_id, v_user.user_id, 'text_template_changed',
    case when v_template is null then 'Back to the default text' else 'New text' end);
end
$$;

-- ---------- record_reminder: same as 20261210040000, plus the consent ----------

create or replace function public.record_reminder(p_member_id uuid)
returns public.renewal_reminder
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user     public.app_user;
  v_member   public.member;
  v_end      date;
  v_reminder public.renewal_reminder;
begin
  v_user := public.require_gym_writer(array['owner', 'staff']);
  select * into v_member from public.member m
  where m.member_id = p_member_id and m.gym_id = v_user.gym_id
    and m.status = 'active' and m.anonymized_at is null;
  if not found then
    raise exception 'member_not_found';
  end if;
  if v_member.text_consent_at is null then
    raise exception 'no_text_consent';
  end if;

  select max(ms.end_date) into v_end from public.membership ms
  where ms.member_id = p_member_id and ms.status in ('active', 'frozen');

  insert into public.renewal_reminder (gym_id, member_id, membership_end, sent_by)
  values (v_user.gym_id, p_member_id, v_end, v_user.user_id)
  returning * into v_reminder;
  return v_reminder;
end
$$;

-- ---------- Access ----------

revoke all on function
  public.clear_text_consent(),
  public.register_member(text, text, text, text, text, uuid, text, text, boolean),
  public.set_text_consent(uuid, boolean),
  public.save_text_template(text),
  public.record_reminder(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  public.register_member(text, text, text, text, text, uuid, text, text, boolean),
  public.set_text_consent(uuid, boolean),
  public.save_text_template(text),
  public.record_reminder(uuid)
to authenticated;
