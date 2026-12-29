# Luminous 2.0 development and release report

## Release decision

The local release candidate builds. The connected Supabase project now has migrations 006 and 008 applied through the SQL editor. Migration 007 was already present. The local server flag is enabled. The linked Vercel production settings are configured for the next deployment. No application deployment or user login change was performed. This report covers Phase 6 and the subsequent master brief. The latter takes precedence on colours and navigation.

## Findings and implementation

| Finding | Change | Verification and limits |
| --- | --- | --- |
| Server scans, saved rows and conversations depended on process memory. A restart or another serverless instance could lose that state. The local cache selected only some fields and capped the list. | New optional server storage, stable scan IDs, local recovery, protected entries outside the 25 recent slots and server deletion markers. | Browser fixture reload and cache tests passed. The original production browser suspension was not reproduced. |
| Returning to results did not always recover the same context. | Save result activity by scan ID, including scroll, disclosure state and expanded state. Flush on page hide, visibility change and exit. Restore cached results without a new AI request. | Fixture question, title and answer restored. Scroll is best effort where content loads late or cached metadata is incomplete. |
| Multiple lists could represent one item differently. | Library groups History, Saved and Collections. Secondary filters include Starred, Liked and saved tools. FolderSheet edits membership by key. Removing a collection leaves the item. Save before filing. | Chrome exercised two folders, rename, removal, like and search on a local translation. Some content types remain device-only. |
| History needed a retention policy. | Seven days for new unprotected scans and chats. Protected flags prevent expiry. Release restarts the grace period. Memory cleanup skips active generation and scans referenced by conversations. Cloud uses leases, row locks and deletion markers. | Controlled-clock tests and isolated PostgreSQL checks passed. See operational limits below. |
| Navigation and controls overlapped. | Consolidated the bottom bar into Home, Library, Tools and Settings. Simplified Profile and grouped settings. Added favourite tools and saved tool shortcuts, neutral surfaces, blue interactive accents and shared dialog focus handling. | Browser layout checks and favourite persistence passed. No full screen-reader audit. |
| Context-free recommendations and long generic answers buried questions. | Shared intent rules and prompt guidance, question and answer first with object context, secondary details collapsed, URL and prompt deduplication, structured Smart Buying filters, insights and store actions. | Test cases cover common links and intents. Rules are primarily English. No paid or live AI, shopping or video requests ran. Semantic equivalence and answer accuracy are not guaranteed. |
| Camera label needed motion without rerendering the camera. | Isolated AskLabel timer updates one text node, holds the phrase for 1.5 seconds and stops for focus, input, hidden pages and reduced motion. | Chrome sampled changing text and the complete reduced-motion label. |

## Database and API

Before setup, the configured Supabase service returned PGRST205 for luminous_library during a read-only schema check. Older tables do not expose the expected owner_id shape. This is why the new path is gated. Keep existing user data intact.

Live verification confirmed row-level security on both new tables, a successful rollback-only scan and bookmark test, denied guest reads, successful server reads and an active 15-minute retention schedule. No existing records were edited. Dashboard SQL does not automatically reconcile CLI migration history. Check the target schema before running migrations again. A real signed-in browser session and a completed scheduler run still need verification.

### Checklist for other environments

1. Apply supabase/migrations/008_luminous_library.sql in staging with pg_cron enabled if scheduled cleanup is needed. Verify the luminous-retention schedule runs every 15 minutes. Without pg_cron, schedule public.luminous_expire() separately with a privileged database job. On a long-running Node server the memory timer only covers that process.
2. The additive table uses (owner_id, kind, id) as its primary key, JSON payload and flags, parent reference, revision, creation/update timestamps, expiry, busy lease and deletion marker. Folder rows store references. Indexes cover expiry and parents. Row-level security is on. Browser roles cannot use the table or privileged functions directly. The backend scopes operations to the authenticated user. The service role remains server-only.
3. Set LUMINOUS_LIBRARY_DB=true on the server only after the migration and existing Supabase authentication and admin configuration are verified. Existing account preference sync uses migration 006. Collection sync uses the user's sync preference and skips private sessions. A conflicting local collection copy is kept apart for manual reconciliation.
4. Existing scan and conversation routes use the new store for eligible requests. POST /api/library/:kind/:id changes a single flag with an expected revision. GET and PUT /api/library-folders read or conditionally replace a user's collection index. Conflicting revisions fail instead of overwriting. Existing /api/saved compatibility storage is still process-local.
5. Test with two real staging accounts. Scan, save, file, reload after server restart, log out and in, open an external store, return and verify scroll, then retry offline and stale edits. Confirm saved chats retain their scan and run a controlled expiry cycle on disposable data. Review backups before production activation. Disabling the flag stops using the new records and leaves them intact. No historical backfill or destructive migration was performed.

## Local quality checks

- Production build passed in 1.59 s on the last build. The main JavaScript entry was 382.13 kB, 120.42 kB gzip. This excludes lazy chunks.
- 191 Node tests passed. Repository lint and Git whitespace checks passed.
- Temporary PostgreSQL with separate roles verified migration syntax, permission denial, other-owner and stale writes, protected references, expiry, tombstones and folder revisions. It did not exercise the hosted PostgREST gateway or the cron extension.
- Headless Chrome tested Home, Library, Profile, Tools, Settings, camera idle, Chat, Shopping and Compare at 320, 360, 375, 390, 414, 430, 768 and 1280 CSS pixels. No body width overflow was observed. The scanner has no main element, so its label was measured separately. External calls were blocked. These were layout and local fixture checks.
- Optimizations include memoizing cached result lookup, deferring activity writes, limiting initial Library rendering, deduplicating actions and avoiding camera rerenders during typing. No measured before/after FPS, battery, latency, heap or network improvement is claimed.

## Remaining risks

Local accounts rely on browser storage. Guests use session storage. Quota pressure can remove previews or prevent caching. Disabling explanation caching limits recovery. Device-only favourites, saved tools, translations and other local content are not fully replicated by folder sync. Old translation keys with embedded text stay local. A conflicting folder copy has no automated merge. The cloud chat list currently reads up to 500 entries. Scan history fetches pages including inline images, which needs large-account load testing. Inline payload deletion does not clean up unrelated object storage, indexes or external AI-provider data. No independent media garbage collector was deployed. Leases may delay deletion. Retention is not guaranteed on serverless installations until the scheduled database task is active. Physical iOS and Android, real camera and AI flows, assistive technology, live cloud conflict handling, large libraries and full visual regression still need release testing.

## Changed files

New user-facing components include FolderSheet and AskLabel. Library navigation and filters were consolidated in LibraryPage. The modal and sheet share useDialogFocus. No authentication provider was replaced.

- server/src/agents/visionAgent.js
- server/src/controllers/ai.controller.js
- server/src/controllers/library.controller.js
- server/src/controllers/scan.controller.js
- server/src/orchestrator/orchestrator.js
- server/src/routes/library.routes.js
- server/src/server.js
- shared/personal.js
- src/components/BottomNavigation.jsx
- src/components/BottomSheet.jsx
- src/components/Modal.jsx
- src/components/SmartBuy.jsx
- src/components/Translation.jsx
- src/guide/journey.css
- src/hooks/useScans.js
- src/index.css
- src/interfaces/AdaptiveAnswer.jsx
- src/interfaces/Workbench.jsx
- src/interfaces/store.js
- src/learning/AnswerTools.jsx
- src/learning/Videos.jsx
- src/pages/LibraryPage.jsx
- src/pages/ProfilePage.jsx
- src/pages/ResultsPage.jsx
- src/pages/ScannerPage.jsx
- src/pages/SettingsPage.jsx
- src/pages/ShoppingPage.jsx
- src/personal/Home.jsx
- src/personal/Personalization.jsx
- src/personal/activity.js
- src/personal/features.js
- src/personal/home.css
- src/personal/personal.css
- src/personal/sync.js
- src/shopping/Filters.jsx
- src/shopping/Product.jsx
- src/styles/chat.css
- src/styles/components.css
- src/styles/foundation.css
- src/styles/prism.css
- src/styles/shopping.css
- src/styles/tokens.css
- src/utils/localScans.js
- src/utils/scanCollections.js
- catalog.test.js
- server/src/services/cloudLibrary.js
- server/src/services/retention.js
- server/tests/retention.test.js
- shared/recommendations.js
- src/components/AskLabel.jsx
- src/components/FolderSheet.jsx
- src/hooks/useDialogFocus.js
- src/personal/catalog.js
- src/personal/folderIcons.js
- src/personal/libraryItems.js
- src/services/libraryFlags.js
- src/styles/folders.css
- supabase/migrations/008_luminous_library.sql
