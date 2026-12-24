create table if not exists public.learning_library (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  library jsonb not null check (jsonb_typeof(library) = 'object' and octet_length(library::text) <= 250000)
);
alter table public.learning_library enable row level security;
revoke all on public.learning_library from public, anon;
grant select, insert, update, delete on public.learning_library to authenticated;
drop policy if exists private_learning on public.learning_library;
create policy private_learning on public.learning_library for all to authenticated
using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
