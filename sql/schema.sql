-- COFFEE SHOP DATABASE SCHEMA
-- Run in Supabase SQL Editor

-- Enable UUID
create extension if not exists "uuid-ossp";

-- ============ PROFILES ============
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null,
  phone text,
  avatar_url text,
  membership_id text unique,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ============ USER ROLES ============
create type user_role as enum ('customer','admin','cashier');
create table user_roles (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users on delete cascade not null,
  role user_role not null default 'customer',
  unique(user_id, role)
);

-- ============ CAFE SETTINGS ============
create table cafe_settings (
  id int primary key default 1,
  cafe_name text default 'Coffee Shop',
  logo_url text,
  address text,
  whatsapp text,
  open_hours text,
  description text,
  banner_url text,
  footer_info text,
  membership_target int default 10,
  payment_methods jsonb default '["cash","qris","transfer","ewallet"]'::jsonb,
  updated_at timestamptz default now()
);
insert into cafe_settings (id) values (1) on conflict do nothing;

-- ============ MENU CATEGORIES ============
create table menu_categories (
  id uuid primary key default uuid_generate_v4(),
  name text not null unique,
  slug text not null unique,
  sort_order int default 0,
  created_at timestamptz default now()
);

-- ============ MENU PRODUCTS ============
create table menu_products (
  id uuid primary key default uuid_generate_v4(),
  category_id uuid references menu_categories on delete set null,
  name text not null,
  description text,
  price numeric(12,2) not null default 0,
  image_url text,
  is_available boolean default true,
  sizes jsonb default '[]'::jsonb,        -- [{name:"Regular",extra:0},{name:"Large",extra:5000}]
  sugar_levels jsonb default '[]'::jsonb, -- ["Normal","Less Sugar","No Sugar"]
  temperature jsonb default '[]'::jsonb,  -- ["Hot","Iced"]
  toppings jsonb default '[]'::jsonb,     -- [{name:"Extra Shot",price:5000}]
  is_featured boolean default false,
  is_new boolean default false,
  created_at timestamptz default now()
);

-- ============ ORDERS ============
create type order_status as enum (
  'menunggu_konfirmasi','menunggu_pembayaran','dibayar',
  'sedang_disiapkan','siap_diambil','selesai','dibatalkan'
);
create type serving_method as enum ('dine_in','take_away','delivery');

create table orders (
  id uuid primary key default uuid_generate_v4(),
  order_code text unique not null,
  user_id uuid references auth.users on delete set null,
  cashier_id uuid references auth.users on delete set null,
  customer_name text,
  table_number text,
  serving_method serving_method not null default 'dine_in',
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  voucher_id uuid,
  payment_method text,
  payment_status text default 'pending',
  status order_status default 'menunggu_konfirmasi',
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  completed_at timestamptz
);

-- ============ ORDER ITEMS ============
create table order_items (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid references orders on delete cascade not null,
  product_id uuid references menu_products on delete set null,
  product_name text not null,
  size text,
  sugar_level text,
  temperature text,
  toppings jsonb default '[]'::jsonb,
  notes text,
  price numeric(12,2) not null,
  qty int not null default 1,
  subtotal numeric(12,2) not null,
  created_at timestamptz default now()
);

-- ============ PAYMENTS ============
create table payments (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid references orders on delete cascade not null,
  method text not null,
  amount numeric(12,2) not null,
  reference text,
  proof_url text,
  verified_by uuid references auth.users on delete set null,
  verified_at timestamptz,
  status text default 'pending',
  created_at timestamptz default now()
);

-- ============ VISITS ============
create table visits (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users on delete cascade not null,
  order_id uuid references orders on delete set null,
  visit_date date not null default current_date,
  created_at timestamptz default now(),
  unique(user_id, visit_date)
);
create index idx_visits_user on visits(user_id);

-- ============ LOYALTY SETTINGS ============
create table loyalty_settings (
  id int primary key default 1,
  visit_target int default 10,
  reward_validity_days int default 90,
  updated_at timestamptz default now()
);
insert into loyalty_settings (id, visit_target) values (1, 10) on conflict do nothing;

-- ============ REWARDS (catalog) ============
create table rewards (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  description text,
  type text default 'free_item', -- free_item, discount
  product_id uuid references menu_products on delete set null,
  discount_value numeric(12,2) default 0,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- ============ REWARD GRANTS (given to user) ============
create table reward_grants (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users on delete cascade not null,
  reward_id uuid references rewards on delete set null,
  granted_at timestamptz default now(),
  expires_at timestamptz,
  is_used boolean default false,
  used_at timestamptz
);
create index idx_reward_grants_user on reward_grants(user_id);

-- ============ REWARD REDEMPTIONS ============
create table reward_redemptions (
  id uuid primary key default uuid_generate_v4(),
  grant_id uuid references reward_grants on delete cascade not null,
  user_id uuid references auth.users on delete cascade not null,
  order_id uuid references orders on delete set null,
  redeemed_at timestamptz default now()
);

-- ============ VOUCHERS ============
create table vouchers (
  id uuid primary key default uuid_generate_v4(),
  code text unique not null,
  description text,
  discount_type text default 'fixed', -- fixed, percent
  discount_value numeric(12,2) not null,
  min_purchase numeric(12,2) default 0,
  max_uses int,
  used_count int default 0,
  valid_from date default current_date,
  valid_until date,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- ============ STAFF ACTIVITY ============
create table staff_activity (
  id uuid primary key default uuid_generate_v4(),
  staff_id uuid references auth.users on delete cascade not null,
  action text not null,
  detail jsonb,
  created_at timestamptz default now()
);

-- ============ NOTIFICATIONS ============
create table notifications (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users on delete cascade not null,
  title text not null,
  body text,
  is_read boolean default false,
  created_at timestamptz default now()
);
