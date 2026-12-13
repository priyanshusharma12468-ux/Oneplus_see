# Luminous AI — Production Deployment Guide

This guide covers deploying the **Luminous AI** React frontend on **Vercel**, the Express.js backend on **Render** (or any Node.js 20+ host), and **Supabase** for PostgreSQL, Auth, and private Storage.

## 1. Configure Supabase

1. Create a Supabase project and run:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_storage_and_rls.sql`
2. In **Authentication -> URL Configuration**, add your production Vercel URL (e.g. `https://osee-ai.vercel.app`) to **Site URL** and **Redirect URLs**.
3. Copy your project values:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (backend only!)

## 2. Deploy Backend (Render)

The repository includes `render.yaml` configured for `rootDir: server`.

1. Connect your repository in Render and create a **Web Service** (or Blueprint from `render.yaml`).
2. Set the secret environment variables in Render:
   - `NODE_ENV=production`
   - `PORT=4000`
   - `CORS_ORIGINS=https://your-vercel-domain.vercel.app`
   - `SUPABASE_URL=...`
   - `SUPABASE_ANON_KEY=...`
   - `SUPABASE_SERVICE_ROLE_KEY=...`
   - `SUPABASE_STORAGE_BUCKET=osee-scans`
   - `GEMINI_API_KEY=...`
   - `GEMINI_MODEL_FAST=gemini-2.5-flash`
   - `GEMINI_MODEL_REASONING=gemini-2.5-pro`
3. Verify the deployed health endpoint:
   ```bash
   curl https://your-backend.onrender.com/api/health
   ```
   Confirm `integrations.supabaseConfigured: true` and `integrations.geminiConfigured: true`.

## 3. Deploy Frontend (Vercel)

The repository includes `vercel.json` for SPA routing and security headers.

1. Import the repository root in Vercel (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist`).
2. Configure environment variables in Vercel:
   - `VITE_API_BASE_URL=https://your-backend.onrender.com` (the frontend uses this URL for API calls, including on production domains)
   - `VITE_SUPABASE_URL=https://your-project-ref.supabase.co`
   - `VITE_SUPABASE_ANON_KEY=your-supabase-anon-key`
   - `VITE_ENABLE_DEMO_FALLBACK=false`
3. Set Render's `CORS_ORIGINS` to the exact production Vercel origin (scheme + hostname, no path), then redeploy the backend if you change it. Include each production custom domain you use.
4. Deploy and verify:
   - Sign up / sign in via `/auth`
   - Test camera & image upload on `/scan` over HTTPS
   - Verify real-time agent status events and `/results/:id`
   - Verify follow-up chat in `/chat` and search/delete in `/library`
