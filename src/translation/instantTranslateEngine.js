import { quality, subscribeQuality } from '../performance/engine.js';
import { getCachedTranslationSync, warmTranslationMemory } from './cache.js';
import { detectLanguage, scriptRequiresExternalOcr } from './languageEngine.js';
import {
  detectTextRegions,
  disposeOcrEngine,
  hasNativeTextDetector,
  warmupOcrEngine,
} from './ocrEngine.js';
import {
  computeSceneDifference,
  rgbaToLumaGrid,
  TextTrackerEngine,
  TRACK_GRID_H,
  TRACK_GRID_W,
} from './trackerEngine.js';
import { translateItemsProgressive } from './translatorEngine.js';

export function getAdaptiveTranslateConfig(profile = quality(), lastOcrMs = 0) {
  // Avoid stretching the next interval by a one-off model load or cold compile.
  lastOcrMs = Math.min(lastOcrMs, 1200);
  const name = profile?.name || 'Balanced';
  if (name === 'Battery Saver') {
    return {
      tier: 'saver',
      profileName: 'Battery Saver',
      resolutionLabel: '480p',
      ocrIntervalMs: Math.max(1000, Math.round(lastOcrMs * 1.45)),
      trackingFps: 15,
      maxDim: 576,
      qualityLabel: 'Lightweight',
      animations: 'minimal',
    };
  }
  if (name === 'Ultra') {
    return {
      tier: 'high',
      profileName: 'Ultra',
      resolutionLabel: '1080p',
      ocrIntervalMs: Math.max(250, Math.round(lastOcrMs * 1.15)),
      trackingFps: 60,
      maxDim: 960,
      qualityLabel: 'High',
      animations: 'advanced',
    };
  }
  return {
    tier: 'balanced',
    profileName: 'Balanced',
    resolutionLabel: '720p',
    ocrIntervalMs: Math.max(500, Math.round(lastOcrMs * 1.25)),
    trackingFps: 30,
    maxDim: 768,
    qualityLabel: 'Balanced',
    animations: 'smooth',
  };
}

export class InstantTranslateEngine {
  constructor({
    getSourceElement,
    getFrameCrop,
    getSourceLang,
    getTargetLang,
    getOffline,
    getManualRoi,
    onTracks,
    onTracksCommitted,
    onTelemetry,
    onStatus,
    onModelProgress,
  }) {
    this.getSourceElement = getSourceElement;
    this.getFrameCrop = getFrameCrop;
    this.getSourceLang = getSourceLang;
    this.getTargetLang = getTargetLang;
    this.getOffline = getOffline;
    this.getManualRoi = getManualRoi;
    this.onTracks = onTracks;
    this.onTracksCommitted = onTracksCommitted;
    this.onTelemetry = onTelemetry;
    this.onStatus = onStatus;
    this.onModelProgress = onModelProgress;

    this.tracker = new TextTrackerEngine();
    this.running = false;
    this.frozen = false;
    this.ocrInFlight = false;
    this.pendingRescan = false;
    this.disposed = false;

    this.lastOcrAt = 0;
    this.lastOcrMs = 0;
    this.lastTranslateMs = 0;
    this.lastGrid = null;
    this.lastTrackStepAt = 0;
    this.cancelFrame = null;
    this.activeAbort = null;
    this.unsubscribePerf = null;
    this.sampleCanvas = null;
    this.sampleCtx = null;

    this.telemetry = {
      ready: false,
      warming: false,
      backend: 'idle',
      translatorProvider: 'idle',
      detectedLanguage: '',
      ocrMs: 0,
      translateMs: 0,
      regionCount: 0,
      translatedCount: 0,
      ...getAdaptiveTranslateConfig(quality(), 0),
    };
  }

  start() {
    if (this.running || this.disposed) return;
    this.running = true;
    const session = this.session = Symbol();
    this.ready = false;
    this.lastVideoTime = undefined;
    this.sampleStart = 0;

    if (!this.unsubscribePerf) {
      this.unsubscribePerf = subscribeQuality((nextProfile) => {
        this.emitTelemetry(getAdaptiveTranslateConfig(nextProfile, this.lastOcrMs));
      });
    }

    this.emitStatus({ phase: 'warming', message: 'Preparing on-device OCR…' });
    warmTranslationMemory(120).catch(() => {});

    // Warm up OCR lazily on Translation entry without blocking live preview
    const warmup = hasNativeTextDetector()
      ? Promise.resolve({ready: true, backend: 'native'})
      : warmupOcrEngine();
    warmup
      .then((res) => {
        if (this.session !== session || this.disposed) return;
        this.ready = Boolean(res?.ready);
        this.emitTelemetry({
          ready: Boolean(res?.ready),
          warming: false,
          backend: res?.backend || 'wasm',
        });
        this.emitStatus({ phase: 'ready', message: 'InstantTranslate ready' });
        if (this.running) {
          this.triggerOcr(true);
        }
      })
      .catch((error) => {
        if (this.session !== session || this.disposed) return;
        this.emitTelemetry({ ready: false, warming: false, backend: 'error' });
        this.emitStatus({
          phase: 'error',
          message: error?.message || 'Unable to load OCR runtime',
        });
      });

    this.scheduleNextTick();
  }

  cancelTick() {
    this.cancelFrame?.();
    this.cancelFrame = null;
  }

  pause() {
    this.running = false;
    this.session = null;
    this.pendingRescan = false;
    this.cancelTick();
    this.activeAbort?.abort();
  }

  setFrozen(frozen) {
    this.frozen = Boolean(frozen);
    this.cancelTick();
    this.scheduleNextTick();
  }

  resetTracks() {
    this.activeAbort?.abort();
    this.motionGrid = null;
    this.tracker.reset();
    this.lastGrid = null;
    this.onTracks?.([]);
    this.onTracksCommitted?.([]);
  }

  scheduleNextTick() {
    if (!this.running || this.disposed || this.frozen || this.cancelFrame) return;
    const video = this.getSourceElement?.();
    const tick = (ts, metadata) => {
      this.cancelFrame = null;
      if (!this.running || this.disposed || this.frozen) return;
      this.scheduleNextTick();
      const time = metadata?.mediaTime ?? video?.currentTime;
      const fresh = time == null || time !== this.lastVideoTime;
      this.lastVideoTime = time;
      if (!this.sampleStart) {
        this.sampleStart = ts;
        this.frames = this.steps = 0;
      }
      if (fresh) this.frames++;
      const elapsed = ts - this.sampleStart;
      if (elapsed >= 1000) {
        this.emitTelemetry({
          cameraFps: Math.round(this.frames * 1000 / elapsed),
          measuredFps: Math.round(this.steps * 1000 / elapsed),
        });
        this.sampleStart = 0;
      }
      if (!fresh || !this.ready) return;
      const cfg = getAdaptiveTranslateConfig(quality(), this.lastOcrMs);
      const interval = Math.max(1000 / cfg.trackingFps, (this.cost || 0) * 4);
      if (ts - this.lastTrackStepAt < interval - 1) return;
      this.lastTrackStepAt = ts;
      this.steps++;
      const start = performance.now();
      this.stepTracking(cfg);
      this.cost = (this.cost || 0) * 0.8 + (performance.now() - start) * 0.2;
    };
    if (video?.requestVideoFrameCallback) {
      const id = video.requestVideoFrameCallback(tick);
      this.cancelFrame = () => video.cancelVideoFrameCallback(id);
    } else {
      const id = requestAnimationFrame(tick);
      this.cancelFrame = () => cancelAnimationFrame(id);
    }
  }

  captureLumaGrid() {
    const sourceEl = this.getSourceElement?.();
    if (!sourceEl) return null;
    const vw = sourceEl.videoWidth || sourceEl.width;
    const vh = sourceEl.videoHeight || sourceEl.height;
    if (!vw || !vh) return null;

    if (!this.sampleCanvas) {
      this.sampleCanvas = document.createElement('canvas');
      this.sampleCanvas.width = TRACK_GRID_W;
      this.sampleCanvas.height = TRACK_GRID_H;
      this.sampleCtx = this.sampleCanvas.getContext('2d', { willReadFrequently: true });
    }

    const crop = this.getFrameCrop?.(vw, vh) || { sx: 0, sy: 0, sw: vw, sh: vh };
    this.sampleCtx.drawImage(
      sourceEl,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      0,
      0,
      TRACK_GRID_W,
      TRACK_GRID_H,
    );
    const data = this.sampleCtx.getImageData(0, 0, TRACK_GRID_W, TRACK_GRID_H).data;
    return rgbaToLumaGrid(data, TRACK_GRID_W, TRACK_GRID_H, TRACK_GRID_W, TRACK_GRID_H);
  }

  stepTracking(cfg) {
    const grid = this.captureLumaGrid();
    if (!grid) return;

    const now = Date.now();
    const elapsed = now - this.lastOcrAt;
    // Compare to the last tracked image so slow movement accumulates.
    if (this.motionGrid && computeSceneDifference(this.motionGrid, grid).changedRatio < 0.003) {
      const moved = !this.lastGrid || computeSceneDifference(this.lastGrid, grid).changedRatio > 0.06;
      const complete = this.tracker.hasTracks() && this.tracker.getTracks().every(t => t.translated);
      const retry = moved ? 0 : complete ? 8000 : 2000;
      if (!this.ocrInFlight && elapsed >= Math.max(retry, cfg.ocrIntervalMs)) this.triggerOcr(false, grid);
      return;
    }
    this.motionGrid = grid;
    const { tracks, needsRedetect, sceneDiff } = this.tracker.updateFrame(grid, now);
    this.onTracks?.(tracks);

    if (this.ocrInFlight) return;
    const hasSignificantChange = !this.lastGrid ||
      computeSceneDifference(this.lastGrid, grid).changedRatio > 0.14 ||
      (sceneDiff && sceneDiff.changedRatio > 0.18);

    if ((elapsed >= cfg.ocrIntervalMs && (needsRedetect || hasSignificantChange)) ||
      (elapsed >= Math.max(cfg.ocrIntervalMs * 3, 5000))) {
      this.triggerOcr(false, grid);
    }
  }

  async triggerOcr(force = false, preCapturedGrid = null) {
    if (this.disposed || !this.running || !this.ready) return;
    if (this.ocrInFlight) {
      if (force) this.pendingRescan = true;
      return;
    }

    const sourceEl = this.getSourceElement?.();
    if (!sourceEl) return;
    const vw = sourceEl.videoWidth || sourceEl.width;
    const vh = sourceEl.videoHeight || sourceEl.height;
    if (!vw || !vh) return;

    const grid = preCapturedGrid || this.captureLumaGrid();
    if (!force && this.lastGrid && grid && !this.tracker.hasTracks()) {
      const diff = computeSceneDifference(this.lastGrid, grid);
      if (diff.changedRatio < 0.04 && Date.now() - this.lastOcrAt < 1800) {
        return;
      }
    }

    // Cancel stale in-flight translation requests when a newer frame starts processing
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
    const controller = new AbortController();
    this.activeAbort = controller;

    this.ocrInFlight = true;
    this.pendingRescan = false;
    this.lastOcrAt = Date.now();
    this.lastGrid = grid;
    this.motionGrid = grid;

    const cfg = getAdaptiveTranslateConfig(quality(), this.lastOcrMs);
    const frameCrop = this.getFrameCrop?.(vw, vh) || { sx: 0, sy: 0, sw: vw, sh: vh };
    const manualRoi = this.getManualRoi?.() || null;
    const targetLang = this.getTargetLang?.() || 'en';
    const manualSource = this.getSourceLang?.() || 'auto';
    const offline = Boolean(this.getOffline?.());

    try {
      const ocrRes = await detectTextRegions(sourceEl, frameCrop, {
        maxDim: manualRoi ? Math.min(1024, cfg.maxDim + 192) : cfg.maxDim,
        roi: manualRoi,
        useFastHint: !manualRoi,
        minConfidence: 0.42,
      });

      if (controller.signal.aborted || this.disposed) return;

      this.lastOcrMs = ocrRes.ocrMs || this.lastOcrMs;
      // Discard a stale recognition when the user has already moved to a different sign.
      if (!this.frozen && grid && this.motionGrid &&
          computeSceneDifference(grid, this.motionGrid).changedRatio > 0.55) {
        this.pendingRescan = true;
        return;
      }
      const regions = (ocrRes.regions || []).filter(r => r.text.length <= 600).slice(0, 24);

      if (!regions.length && scriptRequiresExternalOcr(manualSource) && !hasNativeTextDetector()) {
        this.emitStatus({
          phase: 'script-hint',
          message: 'Tap Reader for non-Latin script deep recognition',
        });
      }

      const detected = regions.length && manualSource === 'auto'
        ? await detectLanguage(regions.map((r) => r.text).join(' '))
        : { language: manualSource, confidence: 1, engine: 'manual' };

      if (controller.signal.aborted || this.disposed) return;

      // A guessed match must not bypass translation of foreign or mixed-language regions.
      const uncertainMatch = manualSource === 'auto' && !offline && detected?.language === targetLang
        && (detected.confidence < 0.9 || regions.length > 1);
      const sourceLang = uncertainMatch ? 'auto' : detected?.language || manualSource;

      const { tracks } = this.tracker.reconcileDetections(regions, grid, {
        sourceLang,
        targetLang,
      });

      for (const track of tracks) {
        if (!track.translated) {
          const hit = getCachedTranslationSync(track.text, sourceLang, targetLang);
          if (hit) {
            this.tracker.applyTranslationUpdate(track.id, {
              translated: hit.translated,
              sourceLang,
              provider: 'cache',
            });
          }
        }
      }

      this.onTracks?.(this.tracker.getTracks());
      this.onTracksCommitted?.([...this.tracker.getTracks()]);

      const pendingTranslation = tracks.filter((item) => !item.translated && !item.misses).slice(0, 24);
      let latestProvider = 'cache';

      if (pendingTranslation.length) {
        const tStart = performance.now();
        await translateItemsProgressive(pendingTranslation, {
          source: sourceLang,
          target: targetLang,
          offline,
          allowDownload: false,
          signal: controller.signal,
          onModelProgress: (progress) => this.onModelProgress?.(progress),
          onProgressItem: (_index, resolved) => {
            if (!resolved || controller.signal.aborted || this.disposed) return;
            latestProvider = resolved.provider || latestProvider;
            this.tracker.applyTranslationUpdate(resolved.id, {
              translated: resolved.translated,
              sourceLang: resolved.sourceLanguage,
              provider: resolved.provider,
            });
            this.onTracks?.(this.tracker.getTracks());
          },
        });
        if (controller.signal.aborted || this.disposed) return;
        this.lastTranslateMs = Math.round(performance.now() - tStart);
        this.onTracksCommitted?.([...this.tracker.getTracks()]);
      }

      const activeTracks = this.tracker.getTracks();
      const translatedCount = activeTracks.filter((t) => Boolean(t.translated)).length;

      this.emitTelemetry({
        ...getAdaptiveTranslateConfig(quality(), this.lastOcrMs),
        ready: true,
        warming: false,
        backend: ocrRes.backend || this.telemetry.backend,
        translatorProvider: latestProvider,
        detectedLanguage: sourceLang,
        ocrMs: ocrRes.ocrMs || 0,
        translateMs: this.lastTranslateMs,
        regionCount: activeTracks.length,
        translatedCount,
      });

      this.emitStatus({
        phase: activeTracks.length ? 'tracking' : 'scanning',
        message: activeTracks.length
          ? `${activeTracks.length} text ${activeTracks.length === 1 ? 'region' : 'regions'}`
          : 'Point at text to translate',
      });
    } catch (error) {
      if (error?.name !== 'AbortError' && !controller.signal.aborted) {
        this.emitStatus({
          phase: 'error',
          message: error?.message || 'Translation paused',
        });
      }
    } finally {
      if (this.activeAbort === controller) {
        this.activeAbort = null;
      }
      this.ocrInFlight = false;
      if (this.pendingRescan && this.running && !this.disposed) {
        this.pendingRescan = false;
        this.triggerOcr(true);
      }
    }
  }

  emitTelemetry(patch) {
    this.telemetry = { ...this.telemetry, ...patch };
    this.onTelemetry?.(this.telemetry);
  }

  emitStatus(status) {
    this.onStatus?.(status);
  }

  dispose() {
    this.disposed = true;
    this.pause();
    if (this.unsubscribePerf) {
      this.unsubscribePerf();
      this.unsubscribePerf = null;
    }
    this.sampleCanvas = null;
    this.sampleCtx = null;
    this.tracker.reset();
    disposeOcrEngine().catch(() => {});
  }
}
