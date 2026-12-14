import test from 'node:test';
import assert from 'node:assert/strict';

import {
  clearTranslationCache,
  getCachedTranslation,
  getCachedTranslationSync,
  normalizeCacheText,
  setCachedTranslation,
} from './src/translation/cache.js';
import {
  detectLanguage,
  detectLanguageOffline,
  scriptRequiresExternalOcr,
  swapTranslateLanguages,
} from './src/translation/languageEngine.js';
import {
  computeSceneDifference,
  estimateGlobalMotion,
  rgbaToLumaGrid,
  TextTrackerEngine,
  TRACK_GRID_H,
  TRACK_GRID_W,
} from './src/translation/trackerEngine.js';
import { translateItemsProgressive } from './src/translation/translatorEngine.js';

test('cache normalization & synchronous LRU lookup behave accurately', async () => {
  await clearTranslationCache();
  assert.equal(normalizeCacheText('  Bonjour   le\nMonde '), 'Bonjour le Monde');

  await setCachedTranslation({
    text: 'Sortie de secours',
    source: 'fr',
    target: 'en',
    translated: 'Emergency exit',
    provider: 'chrome-translator',
  });

  const syncHit = getCachedTranslationSync('  SORTIE   de secours ', 'fr', 'en');
  assert.ok(syncHit);
  assert.equal(syncHit.translated, 'Emergency exit');

  const asyncHit = await getCachedTranslation('sortie de secours', 'fr', 'en');
  assert.equal(asyncHit.provider, 'chrome-translator');
  assert.equal(getCachedTranslationSync('unknown text', 'fr', 'en'), null);
});

test('language detection identifies non-Latin scripts and common Latin n-grams offline', async () => {
  assert.equal(detectLanguageOffline('प्रवेश द्वार कृपया प्रतीक्षा करें').language, 'hi');
  assert.equal(detectLanguageOffline('営業時間のご案内 10:00〜22:00').language, 'ja');
  assert.equal(detectLanguageOffline('请勿触摸 请保持安静').language, 'zh');
  assert.equal(detectLanguageOffline('Entrée gratuite pour les visiteurs').language, 'fr');
  assert.equal(detectLanguageOffline('Salida de emergencia por favor').language, 'es');

  assert.equal(scriptRequiresExternalOcr('hi'), true);
  assert.equal(scriptRequiresExternalOcr('ar'), true);
  assert.equal(scriptRequiresExternalOcr('fr'), false);

  const detected = await detectLanguage('Bonjour et merci pour votre aide');
  assert.equal(detected.language, 'fr');

  const unchangedSecond = await detectLanguage('Bonjour et merci pour votre aide');
  assert.equal(unchangedSecond.language, 'fr');
});

test('swapTranslateLanguages preserves explicit pairs and promotes auto cleanly', () => {
  const fromExplicit = swapTranslateLanguages('fr', 'English');
  assert.deepEqual(fromExplicit, { sourceCode: 'en', targetName: 'French' });

  const fromAuto = swapTranslateLanguages('auto', 'Japanese');
  assert.deepEqual(fromAuto, { sourceCode: 'ja', targetName: 'English' });
});

test('progressive translator emits cached items synchronously & offline travel glosses without network', async () => {
  await clearTranslationCache();
  await setCachedTranslation({
    text: 'Salida',
    source: 'es',
    target: 'en',
    translated: 'Exit',
    provider: 'chrome-translator',
  });

  const emitted = [];
  await translateItemsProgressive(
    [
      { id: '1', text: 'Salida' },
      { id: '2', text: 'abierto' },
    ],
    {
      source: 'es',
      target: 'en',
      offline: true,
      onProgressItem: (_idx, item) => emitted.push(item),
    },
  );

  assert.equal(emitted.length, 2);
  assert.equal(emitted[0].translated, 'Exit');
  assert.equal(emitted[0].provider, 'cache');
  assert.equal(emitted[1].translated, 'Open');
  assert.equal(emitted[1].provider, 'offline-gloss');
});

test('TextTrackerEngine estimates global motion & preserves unchanged translations across frames', () => {
  const gw = TRACK_GRID_W;
  const gh = TRACK_GRID_H;
  const gridA = new Uint8Array(gw * gh);
  const gridB = new Uint8Array(gw * gh);

  // Paint a sharp rectangular block shifted by (dx=4, dy=2) in gridB
  for (let y = 20; y < 50; y++) {
    for (let x = 24; x < 64; x++) {
      gridA[y * gw + x] = 220;
      gridB[(y + 2) * gw + (x + 4)] = 220;
    }
  }

  const diff = computeSceneDifference(gridA, gridB);
  assert.ok(diff.changedRatio > 0.01);

  const motion = estimateGlobalMotion(gridA, gridB, gw, gh, 9);
  assert.ok(Math.abs(motion.dx - 4 / gw) <= 1.1 / gw);
  assert.ok(Math.abs(motion.dy - 2 / gh) <= 1.1 / gh);

  const tracker = new TextTrackerEngine();
  const initial = tracker.reconcileDetections(
    [
      {
        text: 'Salida',
        confidence: 0.95,
        rect: { x: 24 / gw, y: 20 / gh, w: 40 / gw, h: 30 / gh },
        box: [
          [24 / gw, 20 / gh],
          [64 / gw, 20 / gh],
          [64 / gw, 50 / gh],
          [24 / gw, 50 / gh],
        ],
        angleRad: 0,
      },
    ],
    gridA,
    { sourceLang: 'es', targetLang: 'en', now: 1000 },
  );

  assert.equal(initial.newOrChanged.length, 1);
  tracker.applyTranslationUpdate(initial.tracks[0].id, {
    translated: 'Exit',
    sourceLang: 'es',
    provider: 'cache',
  });

  // Track frame motion
  const step = tracker.updateFrame(gridB, 1050);
  assert.equal(step.tracks.length, 1);
  assert.ok(step.tracks[0].rect.x > 24 / gw);

  // Reconcile matching detection preserves translated value without re-queueing
  const second = tracker.reconcileDetections(
    [
      {
        text: 'Salida',
        confidence: 0.96,
        rect: { x: 28 / gw, y: 22 / gh, w: 40 / gw, h: 30 / gh },
        box: [
          [28 / gw, 22 / gh],
          [68 / gw, 22 / gh],
          [68 / gw, 52 / gh],
          [28 / gw, 52 / gh],
        ],
        angleRad: 0,
      },
    ],
    gridB,
    { sourceLang: 'es', targetLang: 'en', now: 1200 },
  );

  assert.equal(second.newOrChanged.length, 0);
  assert.equal(second.tracks[0].translated, 'Exit');

  // Verify rgbaToLumaGrid downsampling
  const rgba = new Uint8ClampedArray(16 * 16 * 4).fill(200);
  const sample = rgbaToLumaGrid(rgba, 16, 16, 4, 4);
  assert.equal(sample.length, 16);
  assert.ok(sample[0] > 180);
});
import { InstantTranslateEngine, getAdaptiveTranslateConfig } from './src/translation/instantTranslateEngine.js';
import { profiles } from './src/performance/engine.js';
import { resolution } from './src/performance/camera.js';

test('each profile requests its camera rate and sets a distinct live tracking budget', () => {
  for (const [tier, fps] of [['saver',30],['balanced',60],['high',120]]) {
    const profile = profiles[tier];
    assert.equal(resolution(profile).frameRate.ideal, fps);
    assert.equal(getAdaptiveTranslateConfig(profile).trackingFps, fps / 2);
    assert.ok(getAdaptiveTranslateConfig(profile, 9000).ocrIntervalMs < 2000);
  }
});

test('live tracking skips duplicate frames and stops on freeze or pause', () => {
  let pending;
  const video = {
    requestVideoFrameCallback(cb) { pending = cb; return 1; },
    cancelVideoFrameCallback() { pending = null; },
  };
  const engine = new InstantTranslateEngine({ getSourceElement: () => video });
  engine.running = engine.ready = true;
  let count = 0;
  engine.stepTracking = () => count++;
  engine.scheduleNextTick();
  pending(100, {mediaTime:1});
  pending(150, {mediaTime:1});
  pending(200, {mediaTime:2});
  assert.equal(count, 2);
  engine.setFrozen(true);
  assert.equal(pending, null);
  engine.setFrozen(false);
  assert.ok(pending);
  const controller = engine.activeAbort = new AbortController();
  engine.resetTracks();
  assert.ok(controller.signal.aborted);
  engine.pause();
  assert.equal(pending, null);
});

test('stationary view avoids redundant inference but rescans a newly settled scene', () => {
  const engine = new InstantTranslateEngine({});
  const grid = new Uint8Array(TRACK_GRID_W * TRACK_GRID_H);
  engine.captureLumaGrid = () => grid;
  engine.motionGrid = engine.lastGrid = grid;
  engine.lastOcrAt = Date.now() - 1100;
  let scans = 0;
  engine.triggerOcr = () => scans++;
  engine.stepTracking(getAdaptiveTranslateConfig(profiles.balanced));
  assert.equal(scans, 0);
  engine.lastGrid = new Uint8Array(grid.length).fill(128);
  engine.stepTracking(getAdaptiveTranslateConfig(profiles.balanced));
  assert.equal(scans, 1);
});
