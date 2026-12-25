# Luminous personalization

Open Home at / or /home. Camera remains available at /scan. Open Settings → Personalization at /settings/custom.

## Source inventory

New files
- shared/personal.js defines allowed preferences, defaults, shortcuts, AI guidance and conflict handling. shared/filters.js contains the shared shopping filter validation.
- src/personal/Home.jsx, Personalization.jsx and personal.css implement the launch screen, editor, preview, settings and responsive styles.
- src/personal/activity.js, useActivity.js and sync.js handle scoped storage, navigation snapshots and optional sync.
- supabase/migrations/006_personalization.sql adds storage for authenticated sync. personal.test.js exercises the new behavior. docs/personalization.md is this report.

Changed files
- src/App.jsx, src/components/BottomNavigation.jsx, src/context/ThemeContext.jsx and src/utils/preferences.js integrate routes, identity, theme and settings.
- src/pages/ChatPage.jsx, LibraryPage.jsx, ResultsPage.jsx, ScannerPage.jsx, SettingsPage.jsx and ShoppingPage.jsx integrate activity restoration and controls.
- src/interfaces/Workbench.jsx and src/learning/AnswerTools.jsx handle interactive tools and optional answer content.
- src/utils/feedback.js and src/performance/animation.js integrate existing sound, haptics and adaptive motion.
- src/services/intelligence.js, server/src/orchestrator/adaptive.js and server/src/schemas/scan.schema.js integrate AI defaults. server/src/shopping/rank.js imports shared validation.

No new dependencies. This uses the existing React Router, Lucide, Zod, identity provider, scan archive and collections, tool store, shopping shelf, performance engine, AI pipeline and Supabase client.

## How it works

- Four quick actions appear initially. The editor accepts registered IDs only, removes duplicates, previews changes, supports drag and arrow controls and restores defaults. Optional suggestions use local visit counts. They never reorder shortcuts automatically.
- Preferences are scoped to the current owner. Guests use browser session storage. Signed-in users use local storage. Discrete changes apply immediately through preference events, root attributes and the existing performance controls. Explicit requests take priority over AI defaults. AI instructions are preferences and cannot guarantee a particular answer.
- Activity writes wait 450 ms and flush on hide or navigation. Up to 20 records are retained for seven days from their original creation. Three cards appear initially. Unfinished work gets a small ranking bonus. Resume last uses chronological order. Cards reference scans, conversations, saved reports or tools. Unfinished tool inputs may include a working snapshot. Camera frames, recordings and file attachments are excluded.
- On restoration the app checks the owner, allowed destination, age, local scan availability, deletion list, collection protection and saved tool presence as applicable. Resuming doesn't change scan retention. Deleted server conversations may be discovered only on opening. Private sessions pause Continue, shortcut counting and sync. They do not turn off normal application history. Browser storage is accessible to someone with access to that browser profile.
- Scroll position and open sections depend on the current layout and loaded content. Unsaved comparison products that no longer exist locally require a new search. A camera comparison restores the setup only. New sessions without a persistent login cannot recover guest drafts. Existing fixed-size controls may not follow all typography or glass settings.

## Enabling optional cloud sync

1. Apply supabase/migrations/006_personalization.sql once to the existing authenticated Supabase project. This migration has not been run here.
2. Sign in with the same cloud account and enable sync in Personalization → Continuity on each device. Local accounts remain on their device.
3. Verify with two devices and a separate account. Save a budget and reorder shortcuts, return focus to the other device, then check isolation. Clear a synced draft while the second device is offline and verify that reconnecting pulls the cleared version. Check that anonymous access and writes for another owner fail.

The luminous_personal table stores one preferences row and one optional shopping row per owner. Each has a 32 KiB payload limit, schema version, database-managed revision and update time. Row-level security checks auth.uid(). The client pulls on startup, focus, reconnection and manual retry. Writes are debounced by 850 ms. Updates require the known revision. An unseen server revision wins for the whole row, including a cleared shopping payload. Concurrent changes are not merged field by field. Failed updates stay local pending retry. Disabling sync stops transfers and does not erase existing cloud records. Sync excludes local chat drafts, device scroll state, selected product IDs, saved reports, tool inputs, scan contents and private-session flags.

## Verification

- Production Vite build, targeted ESLint and git diff --check passed. Node test suite passed 178 tests including seven personalization tests for registry validation, account isolation, private mode, retention, deletion, shopping payloads, tool restoration, AI options and revision decisions.
- Desktop Chrome at a 375 px mobile viewport with mocked API responses and external requests blocked verified shortcut editing and persistence, a 75,000 INR shopping budget, an unsent question, a calculator value of 15,500, dark theme, Ocean accent and extra-large text. Camera landing made zero media requests. A dismissed tool link redirected home.
- Responsive web controls use native form elements, touch-friendly buttons and reorder arrows. Physical Android devices, Android WebView, iOS, native haptics, screen readers, real AI calls, live database policies, multi-device conflicts and production performance have not been tested. No deployment or native build was performed.
