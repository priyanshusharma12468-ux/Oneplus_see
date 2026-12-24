-- Keep the original owner UUID for scans, bookmarks and private memory.
-- Only the trusted backend can link two independently authenticated sessions.
create table public.clerk_identity_links (
  issuer text not null,
  subject text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (issuer, subject),
  unique (issuer, owner_id)
);

alter table public.clerk_identity_links enable row level security;
revoke all on public.clerk_identity_links from public, anon, authenticated;
grant select, insert on public.clerk_identity_links to service_role;
