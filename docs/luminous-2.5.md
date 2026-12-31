# Luminous 2.5 · Intelligence Update

See more. Understand deeper.

## Baseline audit · 3862ff7

1. React 19 / Vite routes use contexts for authentication, theme and notifications, scoped local caches, and Express APIs shared with Vercel. The server combines an in-process store with optional Supabase persistence.
2. Gemini handles vision, grounded answers, audio sessions and image generation. YouTube metadata, shopping search, Kaggle and the reconstruction worker have separate capabilities. Live uses a constrained short-lived token.
3. Reuse agent orchestration, adaptive reasoning, scan handoffs, streamed chat, cancellation, practice, the validated Zod block registry, KaTeX, ECharts, Three, Comlink, local memory, seven-day retention and the guest quota RPC.
4. Improve duplicated routing rules, context size and continuity, specialist scheduling, object focus, retries and Live frame selection.
5. Missing at baseline are per-region chat handoff, image-aware regeneration (the original action repeats the text), scene-change gating for Live and unified first-token measurements. Provider availability cannot be inferred from a build.
6. Keep existing dependencies. Server settings include GEMINI_API_KEY (or configured Google fallback), YOUTUBE_API_KEY, SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY. See existing deployment and worker guides for optional shopping and GPU settings. Never expose server secrets to Vite.
7. Risks include untrusted OCR in prompts, stale conversation context, repeated frame uploads, ephemeral local state, guest identity loss, vendor throttling and invalid model output. Audit of source and policies does not establish deployed RLS or delivery.
8. Start with server/src/orchestrator, agents and provider, then shared/output.js, ResultsPage, AdaptiveAnswer, ChatPage, live/session.js and tests.
9. Migrations 001–009 cover accounts, storage, GPU jobs, memory, preferences, library and guest usage. Reuse existing JSON records and owner checks. No new migration or destructive data conversion planned.
10. Validate routing first, then region focus and chat, presentation and tool paths, Live, privacy, reliability, security and release checks. Keep main unchanged until approved staging checks pass.

## Development tracker

Branch `development/luminous-2.5`. Status applies to the listed scope. No new dependencies, database changes or mandatory environment variables. Existing production credentials were not copied to preview. The app keeps its current theme, navigation and authentication provider.

| Phase | Feature and status | Changed paths | Evidence and pending work |
|---|---|---|---|
| 1 | Scan and chat routing · Testing | server/src/orchestrator/{intelligence,intentClassifier,orchestrator}.js, agents/chatAgent.js, services/aiProvider.service.js | Intent and context bounds tested. Specialized tools still have individual handlers. Shared generation policy covers Gemini text and shopping requests. Embeddings, Live and image editing use separate protocols. Expand multilingual routing tests. |
| 2 | Object follow-ups · Testing | shared/output.js, src/interfaces/AdaptiveAnswer.jsx, pages/ResultsPage.jsx, server/src/controllers/scan.controller.js | Duplicate boxes and invalid indexes rejected. Live plant scene produced three regions. Subject locations remain model estimates. Verify physical cameras, offline handoffs and more historical scans. |
| 3 | Conversation focus, copy and regeneration · Testing | server/src/controllers/ai.controller.js, schemas/chat.schema.js, src/hooks/useChat.js, pages/ChatPage.jsx, services/chatService.js, learning/AnswerTools.jsx | Controller tests cover distinct conversations, changed selection, ownership and stale regeneration. Regeneration adds a fresh turn and retains the prior reply. Guest chat still waits for quota commit. Test interrupted mobile connections and cloud history. |
| 4 | Validated answer components · Testing | src/interfaces/AdaptiveAnswer.jsx, shared/output.js | Reused existing chart, math, diagram and table registry. Checklist progress uses real checked items. Browser interaction and screen reader passes remain pending. |
| 5 | Tool integration · In Development | server/src/agents/ocrAgent.js, schemas/agent.schema.js, controllers/ai.controller.js, src/pages/ResultsPage.jsx, components/{SeeThrough,Scan360}.jsx | Translation preserves original and separates context. Restored purchase info, clearer estimates and bounded GPU retries. Stop retries does not cancel accepted remote jobs. Existing comparison, shopping, video and simulation tests run locally. Verify live inventory, YouTube, GPU and image generation separately. No dedicated local YouTube key detected. |
| 6 | Live scene sampling · Testing | src/live/{frameGate.js,session.js,LiveDialog.jsx}, server/src/controllers/live.js | Static, changed and refreshed thumbnails tested. Frame ceiling 1 Hz, lower in saver, periodic refresh after 8 seconds. Small changes can be missed. Set VITE_LIVE_SCENE_GATE=false at build to disable gate. Physical microphone, camera, provider audio and interruptions pending. |
| 7 | Optional memory · Testing | src/services/intelligence.js, intelligence.test.js | Private AI requests bypass recall, learning and surveys. Private sessions do not delete stored history. Existing seven-day cleanup and protected-item rules retained. Verify multi-device sync. |
| 8 | Streaming, timeouts and metrics · Testing | src/hooks/useChat.js, server/src/agents/baseAgent.js, services/aiProvider.service.js | Batch partial updates per animation frame. Stop chat after 55 seconds. Optional LUMINOUS_AI_METRICS=true logs generation duration, first streamed text, counts and estimated cost without prompt content. No uploaded crash or heap telemetry. Slow-device benchmarks remain pending. |
| 9 | Isolation and guest access · Testing | server/src/middleware/error.middleware.js, controllers/ai.controller.js, src/services/{guestAccess,apiClient}.js | Local SQL tests cover quotas and concurrency. Local API restored a focused conversation. Guest startup timeout 12 seconds. Verify deployed RLS and OTP on a separate staging database. |
| 10 | Preview release · Blocked | src/components/SettingsViews.jsx, server/tests/intelligence25.test.js, this document | Build, lint and 207 tests passed. Guest API requires staging Supabase configuration. No production release. |

## Checks and release gates

- Run `node --test *.test.js server/tests/*.test.js`, `npm run build`, and `npm run lint`. Baseline 199, final 207. Integration tests use isolated fixtures and local PostgreSQL where applicable.
- Live Gemini smoke test with the bundled plant asset returned Monstera deliciosa in 7,482 ms. The text follow-up resolved the subject in 3,597 ms. App pricing estimates were USD 0.000802 and 0.000356 respectively, not invoice amounts. No performance gain inferred from one run.
- Separate local Express test with the configured Supabase quota store and Gemini returned a plant, glass sphere and books. Selecting index 0 returned plant care advice. Opening the conversation again restored two messages and index 0. Guest usage moved from 0/0 to 1/1.
- Desktop browser checks at 1280 and mobile layouts at 360 and 390 pixels covered Settings, Library, Tools, Ask AI, Live consent and preview Home across the builds. Physical Android, iOS, APK, low-memory and throttled-network coverage is outstanding.
- Preview guest API returned SUPABASE_NOT_CONFIGURED. Provision isolated preview Supabase keys, apply existing migrations including 008 and 009 there, and verify email, policy isolation, cloud restore, protected library items and provider permissions before expanding access. Keep service credentials server-only. Never disable guest checks to unblock a preview.
- Roll out first to internal testers, then a limited cohort after release gates pass. Review generation failures, quota errors and device feedback before promoting. Rollback by retaining or restoring the previous Vercel production deployment from 3862ff7. No database rollback needed.
- [Vercel preview of 267eb6f](https://osee-oll74kls3-priyanshusharma12468-uxs-projects.vercel.app) reached READY. Preview access may require a Vercel login. The temporary CLI automation bypass created during the first preview check was revoked and zero keys remained.
