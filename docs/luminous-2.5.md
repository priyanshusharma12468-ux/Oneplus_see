# Luminous 2.5 · Intelligence Update

See more. Understand deeper.

## Baseline audit · 3862ff7

1. React 19 / Vite routes use contexts for authentication, theme and notifications, scoped local caches, and Express APIs shared with Vercel. The server combines an in-process store with optional Supabase persistence.
2. Gemini handles vision, grounded answers, audio sessions and image generation. YouTube metadata, shopping search, Kaggle and the reconstruction worker have separate capabilities. Live uses a constrained short-lived token.
3. Reuse agent orchestration, adaptive reasoning, scan handoffs, streamed chat, cancellation, practice, the validated Zod block registry, KaTeX, ECharts, Three, Comlink, local memory, seven-day retention and the guest quota RPC.
4. Improve duplicated routing rules, context size and continuity, specialist scheduling, object focus, retries and Live frame selection.
5. Missing at baseline are per-region chat handoff, answer regeneration in chat, scene-change gating for Live and unified first-token measurements. Provider availability cannot be inferred from a build.
6. Keep existing dependencies. Server settings include GEMINI_API_KEY (or configured Google fallback), YOUTUBE_API_KEY, SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY. See existing deployment and worker guides for optional shopping and GPU settings. Never expose server secrets to Vite.
7. Risks include untrusted OCR in prompts, stale conversation context, repeated frame uploads, ephemeral local state, guest identity loss, vendor throttling and invalid model output. Audit of source and policies does not establish deployed RLS or delivery.
8. Start with server/src/orchestrator, agents and provider, then shared/output.js, ResultsPage, AdaptiveAnswer, ChatPage, live/session.js and tests.
9. Migrations 001–009 cover accounts, storage, GPU jobs, memory, preferences, library and guest usage. Reuse existing JSON records and owner checks. No new migration or destructive data conversion planned.
10. Validate routing first, then region focus and chat, presentation and tool paths, Live, privacy, reliability, security and release checks. Keep main unchanged until approved staging checks pass.
