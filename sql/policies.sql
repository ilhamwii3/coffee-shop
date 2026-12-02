-- ROW LEVEL SECURITY

alter table profiles enable row level security;
alter table user_roles enable row level security;
alter table menu_categories enable row level security;
alter table menu_products enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table payments enable row level security;
alter table visits enable row level security;
alter table loyalty_settings enable row level security;
alter table rewards enable row level security;
alter table reward_grants enable row level security;
alter table reward_redemptions enable row level security;
alter table vouchers enable row level security;
alter table staff_activity enable row level security;
alter table cafe_settings enable row level security;
alter table notifications enable row level security;

-- Helper function: is admin
create or replace function public.is_admin()
returns boolean language sql security definer stable as $$
  select exists(select 1 from user_roles where user_id = auth.uid() and role='admin');
$$;

create or replace function public.is_staff()
returns boolean language sql security definer stable as $$
  select exists(select 1 from user_roles where user_id = auth.uid() and role in ('admin','cashier'));
$$;

-- PROFILES
create policy "profiles self read" on profiles for select using (auth.uid() = id or public.is_staff());
create policy "profiles self update" on profiles for update using (auth.uid() = id);
create policy "profiles insert self" on profiles for insert with check (auth.uid() = id);

-- USER ROLES
create policy "roles read self" on user_roles for select using (auth.uid() = user_id or public.is_admin());

-- MENU (public read for available)
create policy "menu cat public read" on menu_categories for select using (true);
create policy "menu prod public read" on menu_products for select using (true);
create policy "menu admin all" on menu_products for all using (public.is_admin());
create policy "menu cat admin all" on menu_categories for all using (public.is_admin());

-- ORDERS
create policy "orders owner read" on orders for select using (auth.uid() = user_id or public.is_staff());
create policy "orders owner insert" on orders for insert with check (auth.uid() = user_id or public.is_staff());
create policy "orders staff update" on orders for update using (public.is_staff() or auth.uid() = user_id);

-- ORDER ITEMS
create policy "items read" on order_items for select using (
  exists(select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_staff()))
);
create policy "items insert" on order_items for insert with check (
  exists(select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_staff()))
);

-- PAYMENTS
create policy "payments read" on payments for select using (
  exists(select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_staff()))
);
create policy "payments insert" on payments for insert with check (
  exists(select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_staff()))
);
create policy "payments staff update" on payments for update using (public.is_staff());

-- VISITS: read self or staff; insert via function only (no direct)
create policy "visits read" on visits for select using (auth.uid() = user_id or public.is_staff());

-- LOYALTY SETTINGS public read
create policy "loyalty read" on loyalty_settings for select using (true);
create policy "loyalty admin" on loyalty_settings for all using (public.is_admin());

-- REWARDS catalog public read
create policy "rewards read" on rewards for select using (true);
create policy "rewards admin" on rewards for all using (public.is_admin());

-- REWARD GRANTS
create policy "grants read self" on reward_grants for select using (auth.uid() = user_id or public.is_staff());
create policy "grants update self" on reward_grants for update using (auth.uid() = user_id or public.is_staff());

-- REDEMPTIONS
create policy "redemptions read" on reward_redemptions for select using (auth.uid() = user_id or public.is_staff());

-- VOUCHERS public read active
create policy "vouchers read" on vouchers for select using (is_active = true or public.is_admin());
create policy "vouchers admin" on vouchers for all using (public.is_admin());

-- STAFF ACTIVITY
create policy "activity read" on staff_activity for select using (public.is_admin() or auth.uid() = staff_id);
create policy "activity insert" on staff_activity for insert with check (public.is_staff());

-- CAFE SETTINGS public read
create policy "cafe read" on cafe_settings for select using (true);
create policy "cafe admin" on cafe_settings for all using (public.is_admin());

-- NOTIFICATIONS
create policy "notif read self" on notifications for select using (auth.uid() = user_id);
create policy "notif update self" on notifications for update using (auth.uid() = user_id);
