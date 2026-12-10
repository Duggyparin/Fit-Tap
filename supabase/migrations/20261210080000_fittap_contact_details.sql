-- =====================================================================
-- FitTap: how gyms reach FitTap. The platform admin sets a contact number,
-- email and social pages in Admin > Settings; owners and staff see them on
-- the "Contact FitTap" page. All optional. Stored on the single
-- platform_setting row (readable by every signed-in user).
-- =====================================================================

alter table public.platform_setting
  add column contact_phone text not null default '',
  add column contact_email text not null default '',
  add column facebook_url  text not null default '',
  add column instagram_url text not null default '',
  add column tiktok_url    text not null default '';

-- FitTap's contact number to start with (change it in Admin > Settings).
-- Only fills an empty number, so pushing again never overwrites a newer one.
insert into public.platform_setting (id) values (true) on conflict (id) do nothing;
update public.platform_setting s set contact_phone = '09938206844'
where s.id and s.contact_phone = '';

-- Empty = not shown. Links must be https:// pages of that network.
create or replace function public.admin_set_contact_details(
  p_phone text, p_email text, p_facebook text, p_instagram text, p_tiktok text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin     public.app_user;
  v_phone     text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_email     text := lower(trim(coalesce(p_email, '')));
  v_facebook  text := trim(coalesce(p_facebook, ''));
  v_instagram text := trim(coalesce(p_instagram, ''));
  v_tiktok    text := trim(coalesce(p_tiktok, ''));
begin
  v_admin := public.require_admin();
  if v_phone <> '' and v_phone !~ '^09\d{9}$' then
    raise exception 'bad_phone';
  end if;
  if v_email <> '' and v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'email_invalid';
  end if;
  if (v_facebook <> '' and v_facebook !~* '^https://([a-z0-9-]+\.)?(facebook\.com|fb\.com)/\S+$')
     or (v_instagram <> '' and v_instagram !~* '^https://([a-z0-9-]+\.)?instagram\.com/\S+$')
     or (v_tiktok <> '' and v_tiktok !~* '^https://([a-z0-9-]+\.)?tiktok\.com/\S+$') then
    raise exception 'bad_link';
  end if;

  insert into public.platform_setting (id) values (true) on conflict (id) do nothing;
  update public.platform_setting s
  set contact_phone = v_phone, contact_email = left(v_email, 120),
      facebook_url = left(v_facebook, 300), instagram_url = left(v_instagram, 300),
      tiktok_url = left(v_tiktok, 300),
      updated_at = now(), updated_by = v_admin.user_id
  where s.id;
  perform public.log_admin('contact_details_changed', null, 'Contact details for gyms');
end
$$;

-- Same as 20261210060000, but it also creates the settings row if it is
-- missing (for example after restoring a backup made before that migration),
-- instead of saving nothing.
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

  insert into public.platform_setting (id) values (true) on conflict (id) do nothing;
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

revoke all on function public.admin_set_contact_details(text, text, text, text, text)
from public, anon, authenticated, service_role;
grant execute on function public.admin_set_contact_details(text, text, text, text, text)
to authenticated;
