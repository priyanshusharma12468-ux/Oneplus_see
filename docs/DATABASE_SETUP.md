# Luminous AI — Database & Authentication Setup (Supabase)

Luminous AI uses **Supabase** (PostgreSQL, Supabase Auth, and private Supabase Storage) with strict **Row Level Security (RLS)** so users can only access their own records and images.

## 1. Tables Overview

| Table | Purpose | Ownership Column |
| :--- | :--- | :--- |
| `profiles` | User profile & UI preferences (`theme`, `notifications`, `saveHistory`) | `id` (`auth.users.id`) |
| `scans` | Uploaded scan image metadata, prompt, intent, and status | `user_id` |
| `scan_results` | Structured multi-agent output (`title`, `summary`, `details`, `sources`, etc.) | `user_id` |
| `conversations` | AI chat threads optionally linked to a `scan_id` | `user_id` |
| `messages` | User and assistant messages within a conversation | `user_id` |
| `agent_logs` | Per-agent execution stage, duration, token counts, and estimated cost | `user_id` |
| `saved_items` | Bookmarked scans with optional notes and tags | `user_id` |

## 2. Applying Migrations

1. Create a new project in [Supabase](https://supabase.com).
2. Open the **SQL Editor** in the Supabase dashboard (or use the Supabase CLI `supabase db push`).
3. Run the migration files in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_storage_and_rls.sql`

## 3. Private Storage Bucket

Migration `002_storage_and_rls.sql` provisions a **private** bucket named `osee-scans` (`public = false`, 10 MB limit, JPEG/PNG/WebP/HEIC only).

- Objects are stored under `<user_id>/<scan_id>.<ext>`.
- The backend validates user ownership before generating time-limited signed URLs or deleting objects.
- Storage RLS policies enforce `auth.uid()::text = (storage.foldername(name))[1]`.

## 4. Security Notes

- **Never** expose `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` frontend variables.
- The frontend uses `VITE_SUPABASE_ANON_KEY` for user sign-in/sign-up and sends the resulting JWT Bearer token to the Express backend.
- The backend verifies the JWT via `supabase.auth.getUser(token)` and never trusts a user ID from the request body.
