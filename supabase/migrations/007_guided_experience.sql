create table public.luminous_tours (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  progress jsonb not null check (jsonb_typeof(progress)='object' and octet_length(progress::text)<=4096)
);
alter table public.luminous_tours enable row level security;
revoke all on public.luminous_tours from public, anon, authenticated;
grant select, insert, update on public.luminous_tours to authenticated;
create policy own_guide on public.luminous_tours for all to authenticated
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
