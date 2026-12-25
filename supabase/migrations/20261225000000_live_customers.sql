-- Keep existing sandbox mappings unchanged when switching Stripe modes.
create table if not exists public.stripe_customer_live (
  user_id uuid primary key references auth.users(id) on delete cascade,
  customer_id text not null unique,
  created_date timestamptz not null default now()
);
alter table public.stripe_customer_live enable row level security;
revoke all on public.stripe_customer_live from anon, authenticated;
grant select, insert on public.stripe_customer_live to service_role;
