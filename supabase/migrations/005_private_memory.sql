-- Optional index. The original note stays on its owner's device.
create extension if not exists vector with schema extensions;

create table public.memory_index (
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  note_id uuid not null,
  model text not null,
  embedding extensions.vector(768) not null,
  expires_at timestamptz not null,
  primary key(owner_id, note_id)
);
alter table public.memory_index enable row level security;
revoke all on public.memory_index from anon, public;
grant select, insert, update, delete on public.memory_index to authenticated;
create policy own_memory on public.memory_index for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id and expires_at <= now() + interval '91 days');

create function public.find_memory(query_vector extensions.vector(768), model_name text)
returns table(note_id uuid) language sql stable security invoker
set search_path = public, extensions as $$
  select m.note_id from public.memory_index m
  where m.owner_id = auth.uid() and m.expires_at > now() and m.model = model_name
  and (m.embedding <=> query_vector) < 0.32
  order by m.embedding <=> query_vector limit 3;
$$;
revoke all on function public.find_memory(extensions.vector, text) from public, anon;
grant execute on function public.find_memory(extensions.vector, text) to authenticated;
