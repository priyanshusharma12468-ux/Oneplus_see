# Luminous 2.5.0 • Android Stage 1

Development branch `development/luminous-2.5`. Checkpoint `checkpoint/before-android-2.5` at 14021a1. No automatic deployment.

## Build

Permanent application ID `com.priyanshusharma.luminous`, version code 1. Retain the ID and signing key across upgrades. Capacitor 8, JDK 21, Gradle wrapper 8.14.3, Android Gradle plugin 8.13.0, SDK 36, minimum API 24. Current Android System WebView required. Use Android Studio with AGP 8.13 support. Set the Gradle JDK to 21. Install SDK Platform 36, Build Tools 35.0.0 and 36.0.0 and Platform Tools.

On the original Windows machine the local build tools are available in PowerShell with

```powershell
$dir = "$HOME\AppData\Local\LuminousBuild"
$env:ANDROID_HOME = "$dir\sdk"
$env:JAVA_HOME = (Get-ChildItem "$dir\java" -Directory)[0].FullName
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"
```

Use the existing public Supabase URL and publishable key in the local frontend environment, plus the project's existing OTP readiness and CAPTCHA configuration. Keep AI keys, service-role keys, SMTP and other secrets on the server. Never use a VITE_ variable for private values. The existing OTP flow takes a code in-app. It does not require an Android callback URL.

```powershell
npm.cmd ci
npm.cmd ci --prefix server
npm.cmd run build
npm.cmd run android:sync
npm.cmd run android:open
npm.cmd run android:run
npm.cmd run android:debug
```

The open and run commands are optional and require Android Studio or a device respectively. The debug command builds and syncs the shared dist bundle before invoking Gradle on Windows. On other platforms run android:sync, then ./gradlew assembleDebug in android. Install with `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`. Only install the debug build on test devices.

For release, set LUMINOUS_STORE to an absolute private keystore path outside the repository. Provide LUMINOUS_STORE_PASSWORD, LUMINOUS_ALIAS and LUMINOUS_KEY_PASSWORD through a secure environment. From android after sync, use `.\gradlew.bat assembleRelease bundleRelease`. Without signing variables the release outputs are unsigned. No production key was generated.

## Android connection

The local app runs at https://localhost with bundled assets. Android uses the LuminousApi Capacitor plugin for first-party API requests to https://osee-ai-jade.vercel.app/api/ only. It supports streamed responses, guest cookies, cancellation, and multipart uploads without allowing redirects or returning cookies to JavaScript. Supabase uses its existing SDK. Website requests still use fetch. The production API rejects WebView preflight requests from localhost, so do not replace this adapter with direct WebView fetch. The APK uses the stable backend until a separately approved server release. Features that require new server behavior must be tested again at release. Guest reservations remain server enforced at two scans and six messages.

Guest follow-up questions use a bounded text excerpt of the linked local result when available. The app does not resubmit the photo for these questions. Test on a fresh guest by scanning, opening Ask Luminous, asking about the subject and verifying the scan count remains unchanged.

## Changelog

- Android shell with camera and microphone permissions on demand, system photo picker, app lifecycle, network events, Back, haptics, splash, status bar, keyboard, share and file adapters. Supabase sessions use Android Keystore-backed encryption. No new database.
- 113 local thinking messages, motion-aware fades, scan cancellation, live status, early signed-in result preview, final analysis and existing contextual results. Guests receive the committed response to protect quota enforcement.
- Worker image resizing with orientation handling, re-encoding and advisory contrast, sharpness and lighting heuristics. Unsupported or undecodable formats can still fall back to the original upload. The Android WebView barcode API crashed on the AOSP image. Android uses the bundled QR worker instead, without native non-QR barcode formats.
- Exact signed-in cache with five-minute expiry, owner and preference checks, matching local scan required. Change VITE_SCAN_REVISION whenever models or prompts change. No scan result cache for guest, private or survey requests.
- One-hour local auto-scan recovery slot per owner when activity, drafts and explanation storage are enabled. Expiry is pruned on access. Offline scans wait while open. Reopen Camera to review or discard after restart. A known server scan ID is checked before manual resubmission. No automatic replay of ambiguous POST failures. Comparison drafts are outside this recovery slot. Cloud writes remain subject to existing account settings and server availability.
- Timeouts and bounded retries on identified pre-processing failures. Existing Gemini model fallback uses jitter. No additional provider was configured.
- In-memory rolling 500-scan metrics in src/performance/scanMetrics.js. Call summarize() from the module during development. Only numeric durations, counts, hit flags and outcome are recorded. Upload-to-headers includes network and server admission overhead. AI time is server orchestration, database time includes guest finalization or cloud writes. First result is receipt, not a measured screen paint. Missing durations are omitted.

## Verification

Run `node --test *.test.js server/tests/*.test.js` and `npm.cmd run lint`. The suite passed 215 tests. In the local HTTP benchmark, 100 requests cycled through five PNG fixtures with mocked AI and authentication. All 100 succeeded. Mean 42.61 ms, median 41.07 ms, p95 71.75 ms. This excludes real inference, device and cloud latency. A separate live server inference on the bundled leaf image returned plant in 5,322 ms. No representative live p95, cache latency or 99.5% reliability claim is supported.

Android 16 x86_64 emulator tests covered installation, cold launch, onboarding, Home, camera permission and synthetic capture, offline wait, cancellation, background and foreground, forced restart, restored image review, gallery selection and Back to Home. No physical device was attached. Android Studio was not installed during this run.

Before release, test a real phone, both themes, restricted permissions, microphone, keyboard, external links, sharing, long lists, restored sign-in, OTP signup, guest quotas across restarts, authenticated sync with web, chat, shopping, saved and starred items, and all tools. Interrupt a live scan and verify one record and a single charge. Test on poor networks and verify elapsed times with diverse camera photos. Release signing and production service tests are still pending.

See [changed files](android-stage1-files.txt) for the source inventory.

The initial debug APK is in artifacts/Luminous-2.5.0-debug.apk (ignored by Git). Android apksigner verified v2 signing. SHA-256 0B40F406CF6F4D0938F99B7DABEF6DA1BB6A80D1874E630507EAD47CD68F74A4. Installation succeeded and Android reported 2,656 ms cold Activity startup on the emulator. This is not time to interactive. The Android instrumentation test for the installed ID, version and bundled index passed (1/1). Run it with .\gradlew.bat :app:connectedDebugAndroidTest from android with a dedicated emulator connected.

## Native HTTPS follow-up

Updated local test APK at artifacts/Luminous-2.5.0-debug.apk, SHA-256 06107002BDF0238B3448F7CEBA8E1D626F1194C4EBB0AF0E740760D759158CF1. Android signature scheme v2 verified. The updated app installed over the previous debug build and retained the guest Library. On an Android 16 emulator a live guest gallery scan identified Monstera deliciosa. After saving and reopening the discovery, Ask Luminous correctly described that plant. The follow-up consumed one message and no additional scan. All 219 Node tests, lint and the production build passed. Physical-device and signed-in cloud workflows still need verification.
