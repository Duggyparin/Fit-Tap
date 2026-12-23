-- FitTap: the platform admin changes a gym's fees after the gym is made
-- (FitTap-Complete.md 12.3 C9; built 2026-12-23).
--
-- Why: the fees were set only when the gym was made (Add gym, or Access
-- requests > Approve > A new gym), and no screen could change them.
--
-- admin_set_fees(gym, monthly fee, setup fee), in centavos:
-- - Platform admin only (require_admin), one transaction, audit log
--   ('fees_changed', with the old and the new amounts).
-- - Same limits as Approve > A new gym: both fees above zero.
-- - A new monthly fee counts from the next payment: payments already made
--   keep their own amount (gym_payment.amount_centavos), and the next
--   payment is worked out from the gym's fee at that time. The due date and
--   the billing cycle do not change.
-- - The setup fee cannot change after it is paid (setup_fee_paid_at set):
--   'setup_fee_paid'. Sending the same amount again is fine.
-- - Nothing changed: no update and no audit line.

-- The admin changes a gym's monthly fee (from the next payment) and its setup
-- fee (only until it is paid). Both above zero; audit log.
create or replace function public.admin_set_fees(
  p_gym_id           uuid,
  p_monthly_centavos integer,
  p_setup_centavos   integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym   public.gym;
  v_parts text[] := '{}';
begin
  perform public.require_admin();
  if p_monthly_centavos is null or p_monthly_centavos <= 0
     or p_setup_centavos is null or p_setup_centavos <= 0 then
    raise exception 'bad_fee';
  end if;

  select * into v_gym from public.gym g where g.gym_id = p_gym_id for update;
  if not found then
    raise exception 'gym_not_found';
  end if;
  if v_gym.setup_fee_paid_at is not null and p_setup_centavos <> v_gym.setup_fee_centavos then
    raise exception 'setup_fee_paid';
  end if;

  if p_monthly_centavos <> v_gym.monthly_fee_centavos then
    v_parts := v_parts || ('Monthly fee ' || public.peso_text(v_gym.monthly_fee_centavos)
                           || ' to ' || public.peso_text(p_monthly_centavos) || ' (from the next payment)');
  end if;
  if p_setup_centavos <> v_gym.setup_fee_centavos then
    v_parts := v_parts || ('Setup fee ' || public.peso_text(v_gym.setup_fee_centavos)
                           || ' to ' || public.peso_text(p_setup_centavos));
  end if;
  if cardinality(v_parts) = 0 then
    return;
  end if;

  update public.gym g
  set monthly_fee_centavos = p_monthly_centavos,
      setup_fee_centavos = p_setup_centavos
  where g.gym_id = p_gym_id;

  perform public.log_admin('fees_changed', p_gym_id, array_to_string(v_parts, '; '));
end
$$;

-- ---------- Grants ----------
-- Supabase grants new functions to anon, authenticated and service_role:
-- take everything away, then give back only what the website needs (the
-- function checks the admin role itself).

revoke all on function public.admin_set_fees(uuid, integer, integer)
from public, anon, authenticated, service_role;

grant execute on function public.admin_set_fees(uuid, integer, integer) to authenticated;
