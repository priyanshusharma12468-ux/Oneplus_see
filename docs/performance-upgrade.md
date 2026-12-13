# Luminous performance audit and upgrade

## What changed

The comparison starts with the local production build that already included the unpushed 360° SeeThrough feature. The file inventory below covers the full working tree relative to e022810, including that feature. Production settings and cloud services were left untouched.

| Audit finding | Implemented response |
| --- | --- |
| QR decoding and the configured Supabase client were on the guest launch path. PDF generation came in with results. | Import QR code processing on demand, use native barcode detection first, defer PDF, and load the cloud client on online sign-in or restoration of an existing cloud session. |
| Changing the selected lens recreated the startup callback. Pending permission grants could outlive their caller. | One camera hook owns the stream. Camera acquisition is serialized and stale grants release their tracks. Mode changes reuse the stream. A hidden tab releases it and resumes only when needed. |
| The scanner sampled brightness, translation and detection on separate schedules. Translation and detection already rejected some stale frames. | Keep local movement checks, debounce detector startup, reuse canvas dimensions, schedule live inference behind explicit actions, and abort stale background tasks. The product and translation components run only for their active mode. |
| The whole scanner could repeat detector renders. Decoding an empty QR result could run twice. | Memoize the live object boundary. Keep detection results inside it. Carry the QR attempt flag into results. Frame data stays out of global state. |
| Full-resolution HDR pixel mapping and multi-pass QR searches blocked the main thread. | Transfer bitmaps to short-lived module workers. Close bitmaps and terminate workers on completion, errors and deadlines. Use canvas fallbacks on unsupported browsers. |
| Static Three.js scenes drew directly on each input. The legacy renderer could draw repeatedly within a display frame. | Coalesce WebGL draws with animation frames, set device pixel ratio and geometry detail by tier, pause hidden draws, dispose renderer, geometry, materials, controls and observers, and defer GLB codecs. Keep the existing canvas guide. |
| Unbounded history responses and full-list rendering could grow with usage. | Page the API by 30, cancel stale history loads, refresh on reconnect and render 24 cards at a time. Fetches still assemble all pages for collection counts, filtering, backup and clear-all. |
| Matching AI lookups could repeat. Existing scan history and app downloads already had separate stores. | Deduplicate eligible pending reads, retry eligible failed reads once, and cache derived 360° estimates, single-photo lessons, text reading responses and the latest GPU GLB by account in IndexedDB. |
| Background UI, audio and model polling could keep consuming resources. | Use visibility and page lifecycle events, pause CSS animations in inactive scanner modes, suspend feedback audio, and pause GPU polling when hidden. Explicit photo work may finish after backgrounding. |

## Architecture and controls

Settings → Performance & battery provides Battery Saver (480p, 30 FPS, 2 s), Balanced (720p, 60 FPS, 1 s), Ultra (1080p, up to 120 FPS, 0.5 s), and Auto. Balanced remains the default. These are preferred resolutions, app render targets and inference intervals. Browser refresh, camera capabilities, detector time, scene changes and server latency affect actual rates. Ultra caps requested video preview at 60 FPS. The browser schedules CSS and native scrolling independently.

The scanner registers the active mode with `src/performance/engine.js`. React mounts and cleans up mode-specific effects and editors. Auto evaluates observed frame times, workload, display size, network hints, CPU concurrency, available memory hints and recent AI latency. It steps down after three pressured samples and back up after eight healthy ones. Changes update active camera constraints, visual settings and WebGL pixel ratio. New procedural meshes use 24, 40 or 64 samples per ring. Offline HTML diagrams still work independently. No separate video recorder or AR tracking engine was present to migrate.

`scheduler.js` serializes participating AI operations, including streamed photo analysis. A foreground action supersedes live work. Abort signals and account checks prevent stale responses being applied across users. Client aborts cannot guarantee remote inference stops. The WebGL model viewer runs only after a reconstruction or import. The optional PartCrafter service accepts one GPU job at a time. The multi-view model remains a silhouette-based estimate. See [GPU setup](../worker/README.md).

`cache.js` uses a SHA-256 key over request context and input, a shared 12 MiB payload budget, 24-hour expiry and oldest-first eviction. The cache skips guests and never stores the input image bytes. Cached outputs can contain recognized text. Settings → Storage & offline shows and clears the current account's derived cache. The existing 25-scan local cache may still store previews. Local profiles share the browser's trust boundary. An exact matching input is required for reuse, except for the latest cached GPU model. AI processing of new images still requires connectivity. Existing app downloads use Cache Storage. Hashed Vite assets have an immutable cache header on Vercel.

Online PartCrafter persistence is optional. Apply `supabase/migrations/003_model_cache.sql` to a staging Supabase project and configure the existing online auth client and GPU worker before enabling production use. The private bucket and job table use owner-scoped policies. GLB reads use a 60-second signed URL. The browser records job state and uploads a completed model only after opt-in. Closing the page before completion can leave an unfinished job record. The existing scan API still uses the in-memory store. No new always-on Realtime subscription was necessary. No migration was applied and no credentials were added.

In a development build open `/?perf` to show React commit duration, frame cadence, observed long tasks, active mode, participating requests, scheduled AI time, worker and stream counts, available heap data, derived cache size and WebGL renderer counters. The production entry excludes this dashboard. Unavailable metrics are left blank or shown as a dash. Worker and request counters cover instrumented operations, not all browser traffic.

## Measurements

One cold run per condition on this Windows host, headless desktop Chrome, requested window 390 × 844, synthetic camera, isolated browser profile. The script applies 20 programmatic mode changes. Sample variation, software rendering, machine load and network simulation limit generalization. Values below are observations, not guarantees.

| Metric | Baseline | Optimized |
| --- | ---: | ---: |
| JavaScript resources completed by first mode controls, bytes | 849,158 | 508,740 |
| Same files individually gzipped, bytes | 269,259 | 170,409 |
| Controls present, ms | 454 | 397 |
| Mean animation frame cadence, FPS | 49 | 54 |
| 95th percentile mode click to second animation frame, ms | 118 | 51 |
| Long tasks observed | 3 | 2 |
| JS heap before → after switching, MiB | 5 → 7 | 4 → 6 |
| Largest paint candidate observed, ms | 3,796 | 3,672 |
| API calls during this local-only scenario | 0 | 0 |
| Peak active camera streams | 1 | 1 |
| Slower delivery, controls present, ms | 2,383 | 1,552 |
| Slower delivery, FPS | 52 | 56 |
| Slower delivery, 95th percentile two-frame delay, ms | 113 | 53 |
| Slower delivery, largest paint candidate, ms | 5,664 | 4,684 |
| Slower delivery, heap before → after, MiB | 5 → 7 | 3 → 6 |

Startup JS decreased 40.1% by raw size and 36.7% by estimated gzip size. JS totals exclude deferred assets, AI weights, CSS, WASM and workers. The slower server sends up to 24,000 bytes per file every 50 ms. It does not emulate a complete cellular connection. The harness delays an invisible resource to collect results. Programmatic clicks do not produce reliable INP or stop the LCP observer as a trusted interaction would. The paint candidate includes dynamic mode changes. The 2.5 s LCP target was exceeded in these observations. Real INP and sustained 60/120 FPS are unverified. Zero API calls here do not establish a reduction in cloud spending.

| Optimized profile | Switches | Mean FPS | p95 two-frame delay | Heap MiB | Streams visible → hidden → visible |
| --- | ---: | ---: | ---: | --- | --- |
| Battery Saver | 20 | 56 | 49 ms | 3 → 5 | 1 → 0 → 1 |
| Ultra | 20 | 56 | 48 ms | 4 → 5 | 1 → 0 → 1 |
| Auto | 90 | 58 | 32 ms | 4 → 9 | 1 → 0 → 1 |
| Balanced | 300 | 59 | 30 ms | 4 → 7 | 1 → 0 → 1 |

Profile tests used synthetic visibility events. The FPS column measures browser callbacks, including idle frames. A 30 FPS rendering target can coexist with higher display callback rates. Heap samples include garbage awaiting collection. The measurements do not demonstrate leak-free extended use.

## Validation and reproduction

Run from the project root with dependencies installed. The benchmark defaults to the Windows Chrome path. Set the CHROME environment variable for another executable. Use an isolated host for synthetic camera tests.

```powershell
npm.cmd run lint
npm.cmd run build
node --test *.test.js server/tests/*.test.js
node scripts/performance.mjs
$env:SLOW='1'
node scripts/performance.mjs
Remove-Item Env:SLOW
$env:PROFILE='auto'
$env:CYCLES='90'
node scripts/performance.mjs
```

- Lint and production build passed. Vite reported a 548 KB deferred MeshViewer chunk. This is outside initial camera startup.
- All 80 automated tests passed. Tests include account isolation, cancellation, queue priority, stale camera permission grants, sustained quality changes and valid multi-view geometry.
- A separate browser probe requested the same derived result twice and called its computation once. A second identity received its own value. Clearing its cache left the first intact. Synthetic 1080p HDR produced JPEG, a blank-frame QR pass returned no match, and worker counts returned to zero.
- A synthetic 2,220,560-byte GLB rendered 100,000 triangles with one draw call in software WebGL. Viewer counters reset on unmount. The earlier nine-photo mock flow completed selection, isolation and GLB round-trip at 320 px.
- Live cloud inference, signed storage access, GPU worker execution, Kaggle, physical camera hardware, power use and prolonged multi-hour sessions remain unverified.

## Limitations and next steps

1. Profile representative Android phones and iPhones with trusted interactions, long sessions, permission interruptions and slow networks. Collect field INP and LCP with consent. Inspect retained heap after forced GC in a controlled lab and compare memory snapshots. Check auto quality recovery under thermal throttling.
2. Test server history on large accounts. Add cursor-backed summaries, thumbnails and on-demand detail reads before migrating existing in-memory records. Old local history still uses synchronous storage. Cached derived values are account-scoped but readable with device or same-origin access.
3. Validate the optional migration with two separate online accounts, private-bucket policies, expired links and failure recovery. Move GPU finalization into a durable backend queue before unattended production use.
4. Camera access needs a secure context. WebGL 2 is needed for interactive generated meshes. Unsupported browsers retain the educational guide and file workflow. OffscreenCanvas and native decoding have fallbacks. IndexedDB may be disabled or evicted. Device memory, network information, long tasks and JS heap reporting vary by browser. Audio and haptics remain subject to browser permissions.
5. Benchmark texture and mesh compression when the assets warrant it. Current generated models are geometry only. The worker reduces face counts before GLB delivery. The viewer accepts bounded uncompressed geometry and rejects external resources. Draco, Meshopt, KTX2, WebGPU and new global state libraries were not added. Real-device evidence should guide further splitting of the deferred Three.js viewer.

## Files changed since e022810

### Modified

- [package-lock.json](../package-lock.json)
- [package.json](../package.json)
- [server/src/controllers/scan.controller.js](../server/src/controllers/scan.controller.js)
- [server/src/routes/scan.routes.js](../server/src/routes/scan.routes.js)
- [src/components/LiveObjectCard.jsx](../src/components/LiveObjectCard.jsx)
- [src/components/LiveTranslation.jsx](../src/components/LiveTranslation.jsx)
- [src/components/SeeThrough.jsx](../src/components/SeeThrough.jsx)
- [src/components/StorageSettings.jsx](../src/components/StorageSettings.jsx)
- [src/context/AuthContext.jsx](../src/context/AuthContext.jsx)
- [src/hooks/useCamera.js](../src/hooks/useCamera.js)
- [src/hooks/useScans.js](../src/hooks/useScans.js)
- [src/main.jsx](../src/main.jsx)
- [src/pages/LibraryPage.jsx](../src/pages/LibraryPage.jsx)
- [src/pages/ResultsPage.jsx](../src/pages/ResultsPage.jsx)
- [src/pages/ScannerPage.jsx](../src/pages/ScannerPage.jsx)
- [src/pages/SettingsPage.jsx](../src/pages/SettingsPage.jsx)
- [src/services/apiClient.js](../src/services/apiClient.js)
- [src/services/scanService.js](../src/services/scanService.js)
- [src/services/supabaseClient.js](../src/services/supabaseClient.js)
- [src/styles/components.css](../src/styles/components.css)
- [src/styles/global.css](../src/styles/global.css)
- [src/styles/seeThrough.css](../src/styles/seeThrough.css)
- [src/utils/feedback.js](../src/utils/feedback.js)
- [src/utils/preferences.js](../src/utils/preferences.js)
- [src/utils/qrDecoder.js](../src/utils/qrDecoder.js)
- [src/utils/seeScene.js](../src/utils/seeScene.js)
- [vercel.json](../vercel.json)

### Added

- [docs/performance-upgrade.md](../docs/performance-upgrade.md)
- [performance.test.js](../performance.test.js)
- [public/partcrafter.ipynb](../public/partcrafter.ipynb)
- [scanMesh.test.js](../scanMesh.test.js)
- [scripts/performance.mjs](../scripts/performance.mjs)
- [server/src/controllers/reconstruction.js](../server/src/controllers/reconstruction.js)
- [server/tests/reconstruction.test.js](../server/tests/reconstruction.test.js)
- [src/components/MeshViewer.jsx](../src/components/MeshViewer.jsx)
- [src/components/Scan360.jsx](../src/components/Scan360.jsx)
- [src/performance/Dashboard.jsx](../src/performance/Dashboard.jsx)
- [src/performance/cache.js](../src/performance/cache.js)
- [src/performance/camera.js](../src/performance/camera.js)
- [src/performance/capture.js](../src/performance/capture.js)
- [src/performance/capture.worker.js](../src/performance/capture.worker.js)
- [src/performance/engine.js](../src/performance/engine.js)
- [src/performance/qr.worker.js](../src/performance/qr.worker.js)
- [src/performance/qrPass.js](../src/performance/qrPass.js)
- [src/performance/scheduler.js](../src/performance/scheduler.js)
- [src/services/cloudModels.js](../src/services/cloudModels.js)
- [src/utils/scanMesh.js](../src/utils/scanMesh.js)
- [supabase/migrations/003_model_cache.sql](../supabase/migrations/003_model_cache.sql)
- [worker/README.md](../worker/README.md)
- [worker/partcrafter.py](../worker/partcrafter.py)
