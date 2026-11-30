-- OSee AI — Row Level Security & Private Storage Configuration
-- Migration 002: Enforce user-owned data isolation across all tables and storage

-- Enable RLS on every table
alter table public.profiles enable row level security;
alter table public.scans enable row level security;
alter table public.scan_results enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.agent_logs enable row level security;
alter table public.saved_items enable row level security;

-- PROFILES
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- SCANS
create policy "Users can view own scans"
  on public.scans for select
  using (auth.uid() = user_id);

create policy "Users can insert own scans"
  on public.scans for insert
  with check (auth.uid() = user_id);

create policy "Users can update own scans"
  on public.scans for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own scans"
  on public.scans for delete
  using (auth.uid() = user_id);

-- SCAN RESULTS
create policy "Users can view own scan results"
  on public.scan_results for select
  using (auth.uid() = user_id);

create policy "Users can insert own scan results"
  on public.scan_results for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own scan results"
  on public.scan_results for delete
  using (auth.uid() = user_id);

-- CONVERSATIONS
create policy "Users can view own conversations"
  on public.conversations for select
  using (auth.uid() = user_id);

create policy "Users can insert own conversations"
  on public.conversations for insert
  with check (auth.uid() = user_id);

create policy "Users can update own conversations"
  on public.conversations for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own conversations"
  on public.conversations for delete
  using (auth.uid() = user_id);

-- MESSAGES
create policy "Users can view own messages"
  on public.messages for select
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.user_id = auth.uid()
    )
  );

create policy "Users can insert own messages"
  on public.messages for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.user_id = auth.uid()
    )
  );

-- AGENT LOGS
create policy "Users can view own agent logs"
  on public.agent_logs for select
  using (auth.uid() = user_id);

create policy "Users can insert own agent logs"
  on public.agent_logs for insert
  with check (auth.uid() = user_id);

-- SAVED ITEMS
create policy "Users can view own saved items"
  on public.saved_items for select
  using (auth.uid() = user_id);

create policy "Users can insert own saved items"
  on public.saved_items for insert
  with check (auth.uid() = user_id);

create policy "Users can update own saved items"
  on public.saved_items for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own saved items"
  on public.saved_items for delete
  using (auth.uid() = user_id);

-- PRIVATE STORAGE BUCKET FOR USER SCANS
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'osee-scans',
  'osee-scans',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

-- Storage RLS policies: users can only read/write/delete inside `<auth.uid()>/...`
create policy "Users can upload own scan objects"
  on storage.objects for insert
  with check (
    bucket_id = 'osee-scans'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can read own scan objects"
  on storage.objects for select
  using (
    bucket_id = 'osee-scans'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can delete own scan objects"
  on storage.objects for delete
  using (
    bucket_id = 'osee-scans'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
