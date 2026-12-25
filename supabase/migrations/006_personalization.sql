-- Run once on the existing authenticated database. Keep cleared rows as versioned tombstones.
create table public.luminous_personal (
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('preferences','shopping')),
  version integer not null default 1 check (version=1),
  revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  payload jsonb check (octet_length(payload::text)<=32768),
  primary key(owner_id,kind)
);
alter table public.luminous_personal enable row level security;
revoke all on public.luminous_personal from public,anon,authenticated;
grant select,insert,update on public.luminous_personal to authenticated;
create policy owner_only on public.luminous_personal for all to authenticated
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create function public.bump_luminous_revision() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='UPDATE' then
    new.revision := old.revision+1;
  else
    new.revision := 1;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger personal_revision before insert or update on public.luminous_personal
for each row execute function public.bump_luminous_revision();
