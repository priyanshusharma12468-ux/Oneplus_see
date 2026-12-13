# Luminous AI

Luminous AI is a mobile-first, full-stack visual intelligence assistant inspired by Apple's minimal hardware/software aesthetic and Google Lens. It combines a React + Vite frontend, an Express.js REST & SSE backend, Supabase (PostgreSQL, Auth, RLS, private Storage), and a multi-agent Gemini AI orchestrator.

---

## Project Structure

```text
Oneplus_see/
├── src/                      # React + Vite frontend (JavaScript)
│   ├── components/           # Reusable UI & motion primitives
│   ├── context/              # Auth, Theme, and Notification providers
│   ├── hooks/                # useCamera, useImageUpload, useScans, useChat, useNotifications
│   ├── pages/                # Lazy-loaded routes (Home, Scanner, Results, Chat, Library, Profile, Auth)
│   ├── services/             # API client, SSE stream reader, Supabase client, domain services
│   ├── styles/               # Design tokens, global styles, mobile-first layout, components
│   └── utils/                # Framer Motion presets & client-side image validation/compression
├── server/                   # Express.js ES-module backend
│   ├── src/
│   │   ├── agents/           # Vision, OCR, Food, Knowledge, Research, Chat agents
│   │   ├── config/           # Zod-validated env config, constants, Supabase clients
│   │   ├── controllers/      # Route controllers (auth, scan, ai, library)
│   │   ├── middleware/       # Auth JWT verification, Multer upload, Zod validate, rate limit, error
│   │   ├── orchestrator/     # Intent classifier & controlled multi-agent orchestrator
│   │   ├── routes/           # REST & SSE endpoints
│   │   ├── schemas/          # Zod request & structured output schemas
│   │   ├── services/         # Gemini AI provider, Supabase DB/Storage, real-time EventBus
│   │   └── utils/            # Magic-byte image validation, timeout/retry, logger, API envelopes
│   └── tests/                # Node test runner unit & Supertest API tests
├── supabase/
│   └── migrations/           # PostgreSQL tables, triggers, RLS policies, private storage bucket
├── docs/
│   ├── DATABASE_SETUP.md     # Supabase schema, RLS, and private storage guide
│   ├── AGENT_ARCHITECTURE.md # Multi-agent orchestration & extension guide
│   └── DEPLOYMENT_GUIDE.md   # Vercel + Render + Supabase production deployment guide
├── vercel.json               # Frontend SPA rewrite & security headers
└── render.yaml               # Backend Web Service blueprint
```

---

## Quick Start (Local Development)

### 1. Prerequisites
- Node.js 20+
- A [Supabase](https://supabase.com) project with migrations applied (`supabase/migrations/001_initial_schema.sql` and `002_storage_and_rls.sql`)
- A [Google Gemini API key](https://aistudio.google.com/)

### 2. Install Dependencies
```bash
# Frontend dependencies (root)
npm install

# Backend dependencies
npm --prefix server install
```

### 3. Configure Environment Variables

**Frontend (`.env.local` in root):**
```bash
cp .env.example .env.local
```
Populate `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.

**Backend (`server/.env`):**
```bash
cp server/.env.example server/.env
```
Populate `GEMINI_API_KEY` and `CORS_ORIGINS`. Keep the Gemini key only in `server/.env`; never add it to frontend environment variables or commit it. If a key has been shared publicly, revoke it and generate a replacement.

### 4. Run Locally
```bash
# Terminal 1 — Express backend (port 4000)
npm --prefix server run dev

# Terminal 2 — Vite frontend (port 5173)
npm run dev
```

---

## Verification & Testing

```bash
# Lint entire codebase (frontend + backend)
npm run lint

# Production frontend build
npm run build

# Backend unit, agent, orchestrator, and API tests
npm --prefix server test
```

---

## Documentation
- [Database & Auth Setup](file:///d:/Project/Oneplus_see/docs/DATABASE_SETUP.md)
- [Multi-Agent Architecture](file:///d:/Project/Oneplus_see/docs/AGENT_ARCHITECTURE.md)
- [Production Deployment Guide](file:///d:/Project/Oneplus_see/docs/DEPLOYMENT_GUIDE.md)
