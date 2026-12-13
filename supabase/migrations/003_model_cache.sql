-- Optional, authenticated PartCrafter storage. No access for local identities.
create table public.model_jobs (
  owner_id uuid not null references auth.users(id) on delete cascade,
  job text not null check(job ~ '^[a-f0-9]{32}$'),
  status text not null check(status in ('processing','ready','failed')),
  created_at timestamptz not null default now(),
  primary key(owner_id,job)
);
create index model_jobs_recent on public.model_jobs(owner_id,created_at desc);
alter table public.model_jobs enable row level security;
revoke all on public.model_jobs from anon, public;
grant select,insert,update,delete on public.model_jobs to authenticated;
create policy own_models on public.model_jobs for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('luminous-models','luminous-models',false,4000000,array['model/gltf-binary']);
create policy own_model_objects on storage.objects for all to authenticated
  using (bucket_id='luminous-models' and (storage.foldername(name))[1]=(select auth.uid())::text)
  with check (bucket_id='luminous-models' and (storage.foldername(name))[1]=(select auth.uid())::text);
