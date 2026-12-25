-- Optional schema if you choose Supabase (Postgres) instead of Upstash Redis.
-- Run this once in Supabase Dashboard -> SQL Editor, then add SUPABASE_URL and
-- SUPABASE_SERVICE_ROLE_KEY to Vercel Environment Variables.

create table if not exists public.axcela_kv_store (
  collection text not null,
  id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);

create index if not exists idx_axcela_kv_store_collection_updated
  on public.axcela_kv_store (collection, updated_at desc);

alter table public.axcela_kv_store enable row level security;
-- Server accesses this table via SUPABASE_SERVICE_ROLE_KEY (bypasses RLS securely on backend).
