-- CORE LOGIC: record visit & grant rewards when order completes.

create or replace function public.complete_order(p_order_id uuid)
returns jsonb language plpgsql security definer as $$
declare
  v_order orders;
  v_uid uuid;
  v_target int;
  v_visit_inserted boolean := false;
  v_total_visits int;
  v_reward_granted boolean := false;
  v_reward reward_grants;
  v_reward_count int;
  v_validity int;
  v_reward_catalog rewards;
begin
  select * into v_order from orders where id = p_order_id;
  if v_order is null then raise exception 'Order not found'; end if;
  if v_order.status = 'selesai' then raise exception 'Order already completed'; end if;
  if v_order.status = 'dibatalkan' then raise exception 'Order cancelled'; end if;

  -- Update status
  update orders set status='selesai', completed_at=now(), updated_at=now() where id = p_order_id;

  -- Only count visit for dine_in/take_away, linked user, paid
  if v_order.user_id is not null
     and v_order.serving_method in ('dine_in','take_away')
     and v_order.payment_status in ('paid','verified') then

    insert into visits (user_id, order_id, visit_date)
    values (v_order.user_id, p_order_id, current_date)
    on conflict (user_id, visit_date) do nothing;

    v_visit_inserted := found;

    -- Count total visits
    select count(*) into v_total_visits from visits where user_id = v_order.user_id;

    select visit_target into v_target from loyalty_settings where id = 1;
    if v_target is null then v_target := 10; end if;

    select reward_validity_days into v_validity from loyalty_settings where id = 1;

    -- Count existing unused grants
    select count(*) into v_reward_count from reward_grants
    where user_id = v_order.user_id and is_used = false;

    -- Expected rewards: floor(total_visits / target).
    -- If reward_count < expected, grant one.
    if v_total_visits > 0 and (v_total_visits % v_target) = 0 then
      if v_reward_count < (v_total_visits / v_target) then
        select * into v_reward_catalog from rewards where is_active = true order by created_at limit 1;
        insert into reward_grants (user_id, reward_id, expires_at)
        values (
          v_order.user_id,
          v_reward_catalog.id,
          case when v_validity is not null then now() + (v_validity || ' days')::interval else null end
        )
        returning * into v_reward;
        v_reward_granted := true;

        insert into notifications (user_id, title, body)
        values (v_order.user_id, 'Reward Baru!', 'Selamat! Anda mendapat reward gratis karena telah berkunjung ' || v_total_visits || ' hari.');
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'success', true,
    'visit_recorded', v_visit_inserted,
    'total_visits', v_total_visits,
    'reward_granted', v_reward_granted
  );
end;
$$;

-- Verify payment
create or replace function public.verify_payment(p_order_id uuid, p_staff uuid)
returns void language plpgsql security definer as $$
begin
  update payments set status='verified', verified_by=p_staff, verified_at=now() where order_id=p_order_id;
  update orders set payment_status='paid', status='dibayar', updated_at=now() where id=p_order_id;
end;
$$;

-- Redeem reward
create or replace function public.redeem_reward(p_grant_id uuid, p_order_id uuid)
returns void language plpgsql security definer as $$
declare v_grant reward_grants;
begin
  select * into v_grant from reward_grants where id=p_grant_id and user_id=auth.uid();
  if v_grant is null then raise exception 'Reward not found'; end if;
  if v_grant.is_used then raise exception 'Reward already used'; end if;
  if v_grant.expires_at is not null and v_grant.expires_at < now() then raise exception 'Reward expired'; end if;

  update reward_grants set is_used=true, used_at=now() where id=p_grant_id;
  insert into reward_redemptions (grant_id, user_id, order_id) values (p_grant_id, auth.uid(), p_order_id);
end;
$$;

-- Generate membership ID on new user
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
declare v_mid text;
begin
  v_mid := 'CS' || lpad(floor(random()*100000)::text, 5, '0');
  insert into profiles (id, full_name, membership_id)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name','Customer'), v_mid);
  insert into user_roles (user_id, role) values (new.id, 'customer') on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
