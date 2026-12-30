-- Only hashed random credentials and usage metadata. No photos, prompts or raw IPs.
create table if not exists public.luminous_guests (
  id text primary key,
  network text not null,
  created_at timestamptz not null default now(),
  scans int not null default 0 check(scans between 0 and 2),
  chats int not null default 0 check(chats between 0 and 6),
  holds jsonb not null default '{}',
  receipts jsonb not null default '{}'
);
create index if not exists luminous_guest_network on public.luminous_guests(network,created_at);
alter table public.luminous_guests enable row level security;
revoke all on public.luminous_guests from public,anon,authenticated;
grant select,insert,update on public.luminous_guests to service_role;

create or replace function public.luminous_guest(g text, op text, rid text default null,
  kind text default null, net text default null, lease text default null)
returns jsonb language plpgsql set search_path=pg_catalog,public as $$
declare
  r public.luminous_guests;
  s int;
  c int;
  reason text;
  t bigint := extract(epoch from clock_timestamp())::bigint;
begin
  if op='issue' then
    perform pg_advisory_xact_lock(hashtextextended(net, 0));
    if (select count(*) from public.luminous_guests where network=net and created_at>now()-interval '1 hour')>=12 then
      return '{"error":"rate"}';
    end if;
    insert into public.luminous_guests(id,network) values(g,net);
  end if;
  select * into r from public.luminous_guests where id=g for update;
  if not found then return '{"error":"unknown"}'; end if;

  select coalesce(jsonb_object_agg(key,value),'{}') into r.holds
    from jsonb_each(r.holds) where (value->>'until')::bigint>t;
  if op='reserve' then
    if kind not in ('scan','chat','both') or kind is null or rid is null or lease is null then raise exception 'Invalid request'; end if;
    select count(*) filter(where value->>'kind' in ('scan','both')),
           count(*) filter(where value->>'kind' in ('chat','both'))
      into s,c from jsonb_each(r.holds);
    if r.receipts ? rid then reason:='duplicate';
    elsif r.holds ? rid then reason:='busy';
    elsif kind in ('scan','both') and r.scans>=2 then reason:='scan';
    elsif kind in ('chat','both') and r.chats>=6 then reason:='chat';
    elsif (kind in ('scan','both') and r.scans+s>=2) or (kind in ('chat','both') and r.chats+c>=6) then reason:='busy';
    else
      r.holds:=r.holds||jsonb_build_object(rid,jsonb_build_object('kind',kind,'until',t+300,'lease',lease));
    end if;
  elsif op='refund' then
    if lease is not null and r.receipts->rid->>'lease'=lease then
      r.scans:=r.scans-((r.receipts->rid->>'kind') in ('scan','both'))::int;
      r.chats:=r.chats-((r.receipts->rid->>'kind') in ('chat','both'))::int;
      r.receipts:=r.receipts-rid;
    end if;
  elsif op in ('commit','release') then
    if lease is null or (r.holds->rid->>'lease') is distinct from lease then
      if (r.receipts->rid->>'lease') is distinct from lease then reason:='expired'; end if;
    else
      if op='commit' then
        r.scans:=r.scans+((r.holds->rid->>'kind') in ('scan','both'))::int;
        r.chats:=r.chats+((r.holds->rid->>'kind') in ('chat','both'))::int;
        r.receipts:=r.receipts||jsonb_build_object(rid,jsonb_build_object('lease',lease,'kind',r.holds->rid->>'kind'));
      end if;
      r.holds:=r.holds-rid;
    end if;
  end if;
  if op in ('reserve','commit','release','refund') then
    update public.luminous_guests set scans=r.scans,chats=r.chats,holds=r.holds,receipts=r.receipts where id=g;
  end if;
  return jsonb_build_object('scans',r.scans,'chats',r.chats,'error',reason);
end $$;
revoke all on function public.luminous_guest(text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.luminous_guest(text,text,text,text,text,text) to service_role;
