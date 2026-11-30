-- OSee AI — Initial PostgreSQL / Supabase Schema
-- Migration 001: Core tables, relationships, indexes, and helper triggers

create extension if not exists "pgcrypto";

-- Helper function for updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  preferences jsonb not null default '{"theme": "light", "notifications": true, "saveHistory": true}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Automatically provision profile row when a new user registers in Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'User'), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. scans
create table if not exists public.scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null,
  mime_type text not null,
  file_size integer not null check (file_size > 0),
  prompt text,
  intent text,
  status text not null default 'processing' check (status in ('queued', 'processing', 'completed', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_scans_user_created on public.scans (user_id, created_at desc);

drop trigger if exists trg_scans_updated_at on public.scans;
create trigger trg_scans_updated_at
  before update on public.scans
  for each row execute function public.set_updated_at();

-- 3. scan_results
create table if not exists public.scan_results (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null,
  title text not null,
  summary text not null,
  details jsonb not null default '[]'::jsonb,
  agents_used text[] not null default '{}',
  suggested_questions text[] not null default '{}',
  confidence numeric(4, 3),
  sources jsonb not null default '[]'::jsonb,
  raw_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_scan_results_scan_id on public.scan_results (scan_id);
create index if not exists idx_scan_results_user_id on public.scan_results (user_id, created_at desc);

-- 4. conversations
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  scan_id uuid references public.scans(id) on delete set null,
  title text not null default 'Visual Assistant Chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_conversations_user_updated on public.conversations (user_id, updated_at desc);

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

-- 5. messages
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  attachment_scan_id uuid references public.scans(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conversation_created on public.messages (conversation_id, created_at asc);

-- 6. agent_logs
create table if not exists public.agent_logs (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid references public.scans(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  agent_name text not null,
  stage text not null,
  status text not null check (status in ('started', 'completed', 'failed', 'skipped')),
  duration_ms integer,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  estimated_cost_usd numeric(10, 6) not null default 0,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_logs_scan on public.agent_logs (scan_id, created_at asc);
create index if not exists idx_agent_logs_user on public.agent_logs (user_id, created_at desc);

-- 7. saved_items
create table if not exists public.saved_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  scan_id uuid not null references public.scans(id) on delete cascade,
  scan_result_id uuid references public.scan_results(id) on delete cascade,
  notes text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (user_id, scan_id)
);

create index if not exists idx_saved_items_user_created on public.saved_items (user_id, created_at desc);
