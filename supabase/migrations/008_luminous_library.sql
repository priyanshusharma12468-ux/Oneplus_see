-- Additive. No existing scans, profiles, storage objects or auth policies are changed.
create table if not exists public.luminous_library (
 owner_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check (kind in ('scan','chat','folders')),
 id uuid not null,
 parent_id uuid,
 payload jsonb,
 flags jsonb not null default '{}',
 revision integer not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 expires_at timestamptz default now()+interval '7 days',
 busy_until timestamptz,
 deleted_at timestamptz,
 primary key(owner_id,kind,id)
);
alter table public.luminous_library enable row level security;
revoke all on public.luminous_library from public,anon,authenticated;
grant select,insert,update on public.luminous_library to service_role;
create index if not exists luminous_library_due on public.luminous_library(expires_at) where deleted_at is null;
create index if not exists luminous_library_parent on public.luminous_library(owner_id,parent_id) where deleted_at is null;

create or replace function public.luminous_write(who uuid,k text,item uuid,op text,expected integer,body jsonb,parent uuid default null)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare r luminous_library; protected boolean;
begin
 if k='chat' and parent is not null then
   perform 1 from luminous_library where owner_id=who and kind='scan' and id=parent and deleted_at is null for update;
   if not found then raise exception 'Missing context'; end if;
 end if;
 if op='create' then
   insert into luminous_library(owner_id,kind,id,payload,parent_id,expires_at)
     values(who,k,item,body,parent,case when k<>'folders' then now()+interval '7 days' end)
     returning * into r;
 else
   select * into r from luminous_library where owner_id=who and kind=k and id=item and deleted_at is null for update;
   if not found or r.revision<>expected then raise exception 'Missing or changed item'; end if;
   if op='flag' then
     r.flags:=r.flags||body;
   elsif op='replace' and k in ('chat','folders') then
     r.payload:=body;
     if k='chat' then r.expires_at:=now()+interval '7 days'; end if;
   elsif op='delete' then
     if exists(select 1 from luminous_library where owner_id=who and parent_id=item and deleted_at is null)
       or r.busy_until>now() then raise exception 'In use'; end if;
     r.deleted_at:=now(); r.payload:=null;
   else raise exception 'Unsupported operation';
   end if;
   protected:=r.flags @> '{"saved":true}' or r.flags @> '{"liked":true}' or r.flags @> '{"important":true}' or r.flags @> '{"filed":true}';
   update luminous_library set flags=r.flags,payload=r.payload,revision=revision+1,updated_at=now(),deleted_at=r.deleted_at,
     expires_at=case when protected or k='folders' or r.deleted_at is not null then null else coalesce(r.expires_at,now()+interval '7 days') end
     where owner_id=who and kind=k and id=item returning * into r;
 end if;
 return to_jsonb(r)-'payload';
end $$;
revoke execute on function public.luminous_write(uuid,text,uuid,text,integer,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.luminous_write(uuid,text,uuid,text,integer,jsonb,uuid) to service_role;

create or replace function public.luminous_expire() returns void language plpgsql set search_path=public,pg_temp as $$
declare r record;
begin
 for r in select owner_id,kind,id from luminous_library due where expires_at<=now() and deleted_at is null
    and not exists(select 1 from luminous_library linked where linked.owner_id=due.owner_id and linked.parent_id=due.id and linked.deleted_at is null)
    and (busy_until is null or busy_until<now()) order by expires_at limit 500 for update skip locked loop
   if not exists(select 1 from luminous_library where owner_id=r.owner_id and parent_id=r.id and deleted_at is null) then
     update luminous_library set payload=null,deleted_at=now(),expires_at=null,revision=revision+1
       where owner_id=r.owner_id and kind=r.kind and id=r.id and expires_at<=now();
   end if;
 end loop;
end $$;
revoke execute on function public.luminous_expire() from public,anon,authenticated;
-- Install pg_cron in the project first to activate the independent worker.
do $$ begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
   perform cron.schedule('luminous-retention','*/15 * * * *','select public.luminous_expire()');
 end if;
end $$;
