-- Service-only release catalogue. Existing account and content tables remain untouched.
begin;
create table public.release_channels(name text primary key);
insert into public.release_channels values ('development'),('beta'),('priority'),('stable');
create table public.app_releases(
 id uuid primary key default gen_random_uuid(), version text not null, code int not null check(code>0),
 platform text not null check(platform in ('android','web','ios')), kind text not null check(kind in ('native','backend','web','ota')),
 channel text not null references public.release_channels, provider text not null,
 status text not null default 'draft', notes text not null, rules jsonb not null,
 percent int not null check(percent between 1 and 100), scheduled_at timestamptz, published_at timestamptz,
 previous_id uuid references public.app_releases, creator uuid not null, approver uuid,
 created_at timestamptz default now(), revision int not null default 0,
 unique(platform,kind,provider,code,channel)
);
create table public.release_artifacts(
 release_id uuid primary key references public.app_releases, url text not null check(url like 'https://%'),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'), bytes bigint not null check(bytes>0),
 bundle text not null, protocol int not null, evidence text, verified_at timestamptz
);
create table public.application_versions(
 actor text not null, platform text not null, provider text not null, code int not null, version text not null,
 health jsonb, seen_at timestamptz default now(), primary key(actor,platform,provider)
);
create table public.user_update_preferences(
 actor text primary key, diagnostics boolean default false, beta boolean default false, notifications boolean default false
);
create table public.release_eligibility(
 release_id uuid references public.app_releases, actor text, granted_at timestamptz default now(),
 primary key(release_id,actor)
);
create table public.update_notifications(
 release_id uuid, actor text, skipped boolean default false, remind_at timestamptz, shown_at timestamptz,
 primary key(release_id,actor), foreign key(release_id,actor) references public.release_eligibility
);
create table public.update_installation_events(
 id bigint generated always as identity primary key, release_id uuid, actor text,
 event text not null, created_at timestamptz default now(),
 foreign key(release_id,actor) references public.release_eligibility
);
create index on public.update_installation_events(release_id,event,actor);
create table public.admin_audit_logs(
 id bigint generated always as identity primary key, release_id uuid references public.app_releases,
 administrator uuid, action text not null, detail jsonb, created_at timestamptz default now()
);
create table public.rollback_history(
 id bigint generated always as identity primary key, release_id uuid references public.app_releases,
 reason text not null, administrator uuid, created_at timestamptz default now()
);
create table public.release_incidents(
 id bigint generated always as identity primary key, release_id uuid references public.app_releases,
 severity text not null, reason text not null, created_at timestamptz default now()
);
do $$
declare t text;
begin
 foreach t in array array['release_channels','app_releases','release_artifacts','application_versions',
 'user_update_preferences','release_eligibility','update_notifications','update_installation_events',
 'admin_audit_logs','rollback_history','release_incidents'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated, service_role',t);
 execute format('grant select on public.%I to service_role',t);
 end loop;
end $$;

-- Verified account ages and completed scans only. Rank once against a release-specific seed.
create function public.release_audience(r public.app_releases)
returns table(actor text, pos bigint) language sql stable set search_path='' as $$
 with candidates as (
 select u.id::text a,u.created_at,
 case when r.rules->>'order'='active' then
 (select count(*) from public.scans s where s.user_id=u.id and s.status='completed') end activity
 from auth.users u left join public.user_update_preferences p on p.actor=u.id::text
 where u.email_confirmed_at is not null and
 (r.channel<>'beta' or p.beta) and
 (r.channel<>'development' or (r.rules->'testers') ? u.id::text) and
 (r.rules->>'policy'='mandatory' or (
 now()-u.created_at >= make_interval(days=>(r.rules->>'minAge')::int) and
 ((r.rules->>'maxAge') is null or now()-u.created_at < make_interval(days=>(r.rules->>'maxAge')::int+1))))
 and exists(select from public.application_versions v where v.actor=u.id::text and v.platform=r.platform and v.provider=r.provider
 and v.code between (r.rules->>'minBuild')::int and (r.rules->>'maxBuild')::int and v.code<r.code)
 )
 select a,row_number() over(order by activity desc,case when r.rules->>'order'='oldest' then created_at end,md5(r.id::text||a))
 from candidates
$$;
create function public.release_limit(r public.app_releases,n bigint) returns bigint language sql immutable as $$
 select least(coalesce((r.rules->>'cap')::bigint,n),n)*r.percent/100
$$;
create function public.release_estimate(rid uuid) returns bigint language sql security definer set search_path='' as $$
 select case when r.rules->>'order'='random' and r.rules->>'cap' is null and r.rules->>'minAge'='0' and r.rules->>'maxAge' is null
 then (select count(*) from public.release_audience(r) a where abs(hashtext(r.id::text||a.actor)::bigint)%100<r.percent)
 else public.release_limit(r,(select count(*) from public.release_audience(r))) end from public.app_releases r where id=rid
$$;
create function public.release_change(admin_id uuid, op text, d jsonb) returns uuid
 language plpgsql security definer set search_path='' as $$
declare r public.app_releases; target text; a jsonb:=d->'artifact';
begin
 if op='create' then
 insert into public.app_releases(version,code,platform,kind,channel,provider,notes,rules,percent,previous_id,creator)
 values(d->>'version',(d->>'code')::int,d->>'platform',d->>'kind',d->>'channel',d->>'provider',d->>'notes',
 d->'rules',(d->>'percent')::int,(d->>'previous')::uuid,admin_id) returning * into r;
 if r.previous_id is not null and not exists(select from public.app_releases where id=r.previous_id and platform=r.platform
 and kind=r.kind and provider=r.provider and status='stable' and code<r.code) then raise exception 'invalid previous'; end if;
 insert into public.release_artifacts(release_id,url,sha256,bytes,bundle,protocol)
 values(r.id,a->>'url',a->>'sha256',(a->>'bytes')::bigint,a->>'bundle',(a->>'protocol')::int);
 else
 select * into strict r from public.app_releases where id=(d->>'id')::uuid for update;
 if r.revision is distinct from (d->>'revision')::int then raise exception 'stale'; end if;
 target:=case
 when op='build' and r.status='draft' then 'build'
 when op='test' and r.status='build' then 'testing'
 when op='approve' and r.status='testing' and length(trim(d->>'reason'))>=10 then 'approved'
 when op='schedule' and r.status='approved' and (d->>'at')::timestamptz>now() then 'scheduled'
 when op='start' and (r.status='approved' or (r.status='scheduled' and r.scheduled_at<=now())) then 'rolling'
 when op='pause' and r.status in ('rolling','stable') then 'paused'
 when op='resume' and r.status='paused' then 'rolling'
 when op='expand' and r.status='rolling' and (d->>'percent')::int>r.percent then 'rolling'
 when op='complete' and r.status='rolling' and r.percent=100 then 'stable'
 when op='archive' and r.status='stable' then 'archived'
 when op='recover' and r.status in ('paused','failed','rolling','stable') then 'recovery_requested'
 when op='cancel' and r.status not in ('archived','cancelled','stable') then 'cancelled'
 when op='fail' and r.status not in ('archived','cancelled','failed') then 'failed' end;
 if target is null then raise exception 'invalid transition'; end if;
 if op='approve' then
 update public.release_artifacts set evidence=d->>'reason' where release_id=r.id;
 r.approver:=admin_id;
 end if;
 if op in ('start','resume','expand','complete') then
 if r.approver is null or r.provider not in ('direct','website') or d->>'verified' is distinct from 'true'
 then raise exception 'provider unverified'; end if;
 perform pg_advisory_xact_lock(hashtext(r.platform||r.provider||r.kind||r.channel));
 if exists(select from public.app_releases where platform=r.platform and provider=r.provider and kind=r.kind
 and channel=r.channel and code>r.code and published_at is not null) then raise exception 'newer release'; end if;
 -- Freeze ranked cohorts at start. Expanding adds seats without displacing earlier members.
 if r.rules->>'order'<>'random' or r.rules->>'cap' is not null or r.rules->>'minAge'<>'0' or r.rules->>'maxAge' is not null then
 if op='expand' then r.percent:=(d->>'percent')::int; end if;
 if op in ('start','expand') then
 with pool as materialized (select * from public.release_audience(r))
 insert into public.release_eligibility(release_id,actor)
 select r.id,x.actor from pool x where not exists(select from public.release_eligibility e where e.actor=x.actor and e.release_id=r.id)
 order by x.pos limit greatest(0, public.release_limit(r,(select count(*) from pool))-
 (select count(*) from public.release_eligibility where release_id=r.id));
 end if;
 end if;
 update public.release_artifacts set verified_at=now() where release_id=r.id;
 end if;
 if op='recover' then insert into public.rollback_history(release_id,reason,administrator) values(r.id,d->>'reason',admin_id); end if;
 if op='fail' then insert into public.release_incidents(release_id,severity,reason) values(r.id,'high',d->>'reason'); end if;
 update public.app_releases set status=target, revision=revision+1, approver=r.approver,
 scheduled_at=case when op='schedule' then (d->>'at')::timestamptz else scheduled_at end,
 published_at=case when op='start' then now() else published_at end,
 percent=case when op='expand' then (d->>'percent')::int else percent end where id=r.id;
 end if;
 insert into public.admin_audit_logs(release_id,administrator,action,detail) values(r.id,admin_id,op,d);
 return r.id;
end $$;

create function public.release_check(who text, info jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.app_releases; prefs public.user_update_preferences; n public.update_notifications;
 guest boolean:=who like 'guest:%'; build int:=(info->>'code')::int; result jsonb; eligible boolean;
 mandatory boolean; prompt boolean; action text:=info->>'action'; fails int; attempts int;
begin
 insert into public.application_versions(actor,platform,provider,code,version)
 values(who,info->>'platform',info->>'provider',build,info->>'version')
 on conflict(actor,platform,provider) do update set code=excluded.code,version=excluded.version,seen_at=now();
 insert into public.user_update_preferences(actor,diagnostics,beta,notifications)
 values(who,coalesce((info->>'diagnostics')::boolean,false),not guest and coalesce((info->>'beta')::boolean,false),coalesce((info->>'notifications')::boolean,false))
 on conflict(actor) do update set diagnostics=coalesce((info->>'diagnostics')::boolean,user_update_preferences.diagnostics),beta=not guest and coalesce((info->>'beta')::boolean,user_update_preferences.beta),
 notifications=coalesce((info->>'notifications')::boolean,user_update_preferences.notifications) returning * into prefs;
 if not prefs.diagnostics then update public.application_versions set health=null where actor=who and health is not null;
 else update public.application_versions set health=info->'health' where actor=who and platform=info->>'platform' and provider=info->>'provider'; end if;
 result:=jsonb_build_object('diagnostics',prefs.diagnostics,'beta',prefs.beta,'notifications',prefs.notifications);
 if action='failed' then perform 1 from public.app_releases where status='rolling' order by id for update; end if;
 for r in select * from public.app_releases where platform=info->>'platform' and provider=info->>'provider'
 and status in ('rolling','stable') and kind in ('web','native') and code>build
 and build between (rules->>'minBuild')::int and (rules->>'maxBuild')::int
 and (channel='stable' or (channel='beta' and prefs.beta) or (channel='priority' and not guest)
 or (channel='development' and rules->'testers' ? who))
 order by (rules->>'policy'='mandatory' and build<(rules->>'minimum')::int) desc,code desc,published_at desc for share loop
 mandatory:=r.rules->>'policy'='mandatory' and build<(r.rules->>'minimum')::int;
 eligible:=exists(select from public.release_eligibility where release_id=r.id and actor=who);
 if not eligible then
 if r.rules->>'order'='random' and r.rules->>'cap' is null and r.rules->>'minAge'='0' and r.rules->>'maxAge' is null then
 eligible:=abs(hashtext(r.id::text||who)::bigint)%100<r.percent;

 end if;
 end if;
 if not eligible then continue; end if;
 insert into public.release_eligibility values(r.id,who,now()) on conflict do nothing;
 insert into public.update_notifications(release_id,actor) values(r.id,who) on conflict do nothing;
 select * into n from public.update_notifications where release_id=r.id and actor=who for update;
 if info->>'id'=r.id::text and action is not null then
 if mandatory and action in ('skip','later') then raise exception 'required'; end if;
 if action in ('skip','later') then
 update public.update_notifications set skipped=action='skip',remind_at=now()+make_interval(hours=>(r.rules->>'reminderHours')::int)
 where release_id=r.id and actor=who returning * into n;
 end if;
 insert into public.update_installation_events(release_id,actor,event) values(r.id,who,action);
 if action='failed' and not guest then
 select count(distinct actor) filter(where event='failed'),count(distinct actor) filter(where event='download')
 into fails,attempts from public.update_installation_events where release_id=r.id and actor not like 'guest:%' and created_at>now()-interval '24 hours'
 and actor in (select actor from public.update_installation_events where release_id=r.id and event='download' and created_at>now()-interval '24 hours');
 if attempts>=(r.rules->>'samples')::int and fails*100>=attempts*(r.rules->>'failurePercent')::int then
 update public.app_releases set status='paused',revision=revision+1 where id=r.id and status='rolling';
 if found then
 insert into public.release_incidents(release_id,severity,reason) values(r.id,'high','Download failures above threshold. Inspect artifact and signing before resuming.');
 insert into public.admin_audit_logs(release_id,action,detail) values(r.id,'auto_pause',jsonb_build_object('failed',fails,'attempts',attempts));
 return result;
 end if;
 end if;
 end if;
 end if;
 prompt:=prefs.notifications and (mandatory or not n.skipped) and coalesce(n.remind_at<=now(),true)
 and coalesce(n.shown_at is null or n.shown_at<n.remind_at,false);
 if info->>'announce'='true' and prompt then
 update public.update_notifications set shown_at=now() where release_id=r.id and actor=who;
 else prompt:=false; end if;
 return result||jsonb_build_object('release',jsonb_build_object('id',r.id,'version',r.version,'code',r.code,
 'channel',r.channel,'kind',r.kind,'date',r.published_at,'notes',r.notes,'mandatory',mandatory,
 'due',r.published_at+make_interval(hours=>(r.rules->>'graceHours')::int),'reason',r.rules->>'reason',
 'prompt',prompt,'skipped',n.skipped,'remindAt',n.remind_at,
 'artifact',(select jsonb_build_object('url',url,'bytes',bytes,'sha256',sha256) from public.release_artifacts where release_id=r.id)));
 end loop;
 return result;
end $$;
create view public.release_health_metrics with (security_invoker=true) as
 select r.id,
 (select count(*) from public.release_eligibility e where e.release_id=r.id) eligible,
 (select count(*) from public.update_notifications n where n.release_id=r.id and shown_at is not null) announced,
 (select count(*) from public.application_versions v where v.platform=r.platform and v.provider=r.provider and v.code=r.code
 and v.seen_at>now()-interval '30 days') reported,
 (select count(*) from public.release_eligibility e join public.application_versions v using(actor)
 where e.release_id=r.id and v.platform=r.platform and v.provider=r.provider and v.code=r.code) adopted,
 (select round(100.0*sum((health->>'errors')::int)/nullif(sum((health->>'requests')::int),0),2) from public.application_versions v
 where v.platform=r.platform and v.provider=r.provider and v.code=r.code) api_failure_pct,
 (select round(100.0*sum((health->>'scanErrors')::int)/nullif(sum((health->>'scans')::int),0),2) from public.application_versions v
 where v.platform=r.platform and v.provider=r.provider and v.code=r.code) scan_failure_pct,
 (select sum((health->>'scanMs')::bigint)/nullif(sum((health->>'scans')::int),0) from public.application_versions v
 where v.platform=r.platform and v.provider=r.provider and v.code=r.code) mean_scan_ms,
 (select sum((health->>'authErrors')::int) from public.application_versions v
 where v.platform=r.platform and v.provider=r.provider and v.code=r.code) auth_errors,
 (select sum((health->>'syncErrors')::int) from public.application_versions v
 where v.platform=r.platform and v.provider=r.provider and v.code=r.code) sync_errors,
 count(*) filter(where event='accept') accepted,count(*) filter(where event='later') deferred,
 count(*) filter(where event='skip') skipped,count(*) filter(where event='download') downloads,
 count(*) filter(where event='failed') failures,count(*) filter(where event='installer') installer_opened
 from public.app_releases r left join public.update_installation_events ev on r.id=ev.release_id group by r.id;
revoke all on public.release_health_metrics from public,anon,authenticated;
grant select on public.release_health_metrics to service_role;
revoke execute on function public.release_audience(public.app_releases),public.release_limit(public.app_releases,bigint),
 public.release_change(uuid,text,jsonb),public.release_check(text,jsonb),public.release_estimate(uuid) from public,anon,authenticated;
grant execute on function public.release_change(uuid,text,jsonb), public.release_check(text,jsonb),public.release_estimate(uuid) to service_role;
commit;
