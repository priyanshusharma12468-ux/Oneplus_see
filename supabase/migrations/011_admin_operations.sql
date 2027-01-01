begin;
create table public.luminous_switches(
 name text primary key, enabled boolean not null default true,
 changed_at timestamptz not null default now(), changed_by uuid
);
insert into public.luminous_switches(name) values ('chat'),('shopping'),('simulation'),('seethrough'),('translation'),('live');
create unlogged table public.luminous_presence(
 token uuid primary key, country text not null check(country ~ '^[A-Z]{2}$'), expires_at timestamptz not null
);
create index on public.luminous_presence(expires_at);
alter table public.luminous_switches enable row level security;
alter table public.luminous_presence enable row level security;
revoke all on public.luminous_switches,public.luminous_presence from public,anon,authenticated;
grant select,update on public.luminous_switches to service_role;
grant select,insert,update,delete on public.luminous_presence to service_role;
create view public.luminous_countries with (security_invoker=true) as select country,count(*) as sessions from public.luminous_presence where expires_at>now() group by country;
revoke all on public.luminous_countries from public,anon,authenticated;
grant select on public.luminous_countries to service_role;
commit;
