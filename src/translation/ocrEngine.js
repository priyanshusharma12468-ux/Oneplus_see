import * as Comlink from 'comlink';
import { trackWorker } from '../performance/engine.js';

const OCR_ASSET_CACHE = 'lumio-ocr-assets-v1';
const OCR_STATIC_ASSETS = [
  '/ocr/ch_PP-OCRv4_det_infer.onnx',
  '/ocr/ch_PP-OCRv4_rec_infer.onnx',
  '/ocr/ppocr_keys_v1.txt',
  '/ort/ort-wasm-simd-threaded.mjs',
  '/ort/ort-wasm-simd-threaded.wasm',
];

let rawWorker = null;
let workerProxy = null;
let warmupPromise = null;
let lastStatus = {
  ready: false,
  warming: false,
  backend: 'idle',
  warmupMs: 0,
};

let idleTimer = null;
let nativeDetectorInstance = null;

export function hasNativeTextDetector() {
  return typeof window !== 'undefined' && typeof window.TextDetector === 'function';
}

function getNativeTextDetector() {
  if (!hasNativeTextDetector()) return null;
  if (!nativeDetectorInstance) {
    try {
      nativeDetectorInstance = new window.TextDetector();
    } catch {
      return null;
    }
  }
  return nativeDetectorInstance;
}

function scheduleIdleRelease() {
  if (typeof window === 'undefined') return;
  if (idleTimer) clearTimeout(idleTimer);
  // Release heavy OCR sessions if unused for 90s under memory-constrained environments
  const lowMem = (navigator.deviceMemory || 4) <= 2;
  const delayMs = lowMem ? 35000 : 90000;
  idleTimer = setTimeout(() => {
    if (document.hidden || lowMem) {
      disposeOcrEngine();
    }
  }, delayMs);
}

function getWorkerClient() {
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers unavailable in this environment');
  }
  if (!workerProxy) {
    rawWorker = trackWorker(
      new Worker(new URL('./ocr.worker.js', import.meta.url), {
        type: 'module',
      }),
    );
    workerProxy = Comlink.wrap(rawWorker);
  }
  scheduleIdleRelease();
  return workerProxy;
}

export async function warmupOcrEngine() {
  if (lastStatus.ready && workerProxy) return lastStatus;
  if (warmupPromise) return warmupPromise;

  lastStatus = { ...lastStatus, warming: true };
  warmupPromise = (async () => {
    try {
      const client = getWorkerClient();
      const res = await client.warmup();
      lastStatus = {
        ready: Boolean(res?.ready),
        warming: false,
        backend: res?.backend || 'wasm',
        warmupMs: res?.warmupMs || 0,
      };
      return lastStatus;
    } catch (error) {
      lastStatus = {
        ready: false,
        warming: false,
        backend: 'error',
        warmupMs: 0,
        error: error?.message || 'OCR warmup failed',
      };
      throw error;
    } finally {
      warmupPromise = null;
    }
  })();

  return warmupPromise;
}

export function getOcrEngineStatus() {
  return {
    ...lastStatus,
    nativeTextDetector: hasNativeTextDetector(),
  };
}

export async function recognizeFrameBitmap(bitmap, options = {}) {
  const client = getWorkerClient();
  const result = await client.recognizeBitmap(Comlink.transfer(bitmap, [bitmap]), options);
  if (result?.backend) {
    lastStatus = {
      ...lastStatus,
      ready: true,
      warming: false,
      backend: result.backend,
    };
  }
  return result;
}

/**
 * Optional fast shape-detection hint to locate text-rich bounding boxes before cropping.
 * Returns normalized bounding rect containing detected clusters, or null if unsupported.
 */
export async function detectTextClusterHint(sourceEl, frameCrop) {
  const detector = getNativeTextDetector();
  if (!detector || !sourceEl) return null;
  try {
    const boxes = await detector.detect(sourceEl);
    if (!Array.isArray(boxes) || !boxes.length) return null;

    const fw = frameCrop?.sw || sourceEl.videoWidth || sourceEl.width || 1;
    const fh = frameCrop?.sh || sourceEl.videoHeight || sourceEl.height || 1;
    const ox = frameCrop?.sx || 0;
    const oy = frameCrop?.sy || 0;

    const regions = [];
    let minX = 1;
    let minY = 1;
    let maxX = 0;
    let maxY = 0;
    for (const item of boxes) {
      const b = item.boundingBox;
      if (!b || !b.width || !b.height) continue;
      const nx0 = (b.x - ox) / fw;
      const ny0 = (b.y - oy) / fh;
      const nx1 = (b.x + b.width - ox) / fw;
      const ny1 = (b.y + b.height - oy) / fh;
      if (nx1 <= 0 || ny1 <= 0 || nx0 >= 1 || ny0 >= 1) continue;
      const text = item.rawValue?.trim();
      if (text && nx0 >= 0 && nx1 <= 1 && ny0 >= 0 && ny1 <= 1) {
        regions.push({
          text, rect: { x: nx0, y: ny0, w: nx1 - nx0, h: ny1 - ny0 },
          box: [[nx0,ny0],[nx1,ny0],[nx1,ny1],[nx0,ny1]], angleRad: 0,
          centerDistance: Math.hypot((nx0 + nx1 - 1)/2, (ny0 + ny1 - 1)/2),
        });
      }
      minX = Math.min(minX, Math.max(0, nx0));
      minY = Math.min(minY, Math.max(0, ny0));
      maxX = Math.max(maxX, Math.min(1, nx1));
      maxY = Math.max(maxY, Math.min(1, ny1));
    }

    if (maxX <= minX || maxY <= minY) return null;

    const padX = 0.06;
    const padY = 0.06;
    const x = Math.max(0, minX - padX);
    const y = Math.max(0, minY - padY);
    return {
      roi: {
        x,
        y,
        w: Math.min(1 - x, maxX - minX + padX * 2),
        h: Math.min(1 - y, maxY - minY + padY * 2),
      },
      regions, rawCount: boxes.length,
    };
  } catch {
    return null;
  }
}

/**
 * Grabs an ImageBitmap directly from a <video> or <canvas> crop using hardware paths
 * and executes worker PP-OCRv4 recognition.
 */
export async function detectTextRegions(sourceEl, frameCrop, options = {}) {
  if (!sourceEl || typeof createImageBitmap !== 'function') {
    throw new Error('Video/ImageBitmap capture unavailable');
  }

  const vw = sourceEl.videoWidth || sourceEl.width;
  const vh = sourceEl.videoHeight || sourceEl.height;
  if (!vw || !vh) {
    return { regions: [], backend: lastStatus.backend, ocrMs: 0 };
  }

  const sx = Math.max(0, Math.round(frameCrop?.sx ?? 0));
  const sy = Math.max(0, Math.round(frameCrop?.sy ?? 0));
  const sw = Math.max(16, Math.min(vw - sx, Math.round(frameCrop?.sw ?? vw)));
  const sh = Math.max(16, Math.min(vh - sy, Math.round(frameCrop?.sh ?? vh)));

  let roi = options.roi || null;
  if (!roi && options.useFastHint !== false) {
    const started = performance.now();
    const hint = await detectTextClusterHint(sourceEl, { sx, sy, sw, sh });
    if (hint?.regions.length) {
      return { regions: hint.regions.sort((a,b) => a.centerDistance-b.centerDistance).slice(0, 24),
        backend: 'native', ocrMs: Math.round(performance.now() - started) };
    }
    // Crop tightly when native TextDetector confirms localized text (<65% frame area)
    if (hint?.roi && hint.roi.w * hint.roi.h < 0.68) {
      roi = hint.roi;
    }
  }

  const bitmap = await createImageBitmap(sourceEl, sx, sy, sw, sh);
  return recognizeFrameBitmap(bitmap, {
    maxDim: options.maxDim || 768,
    minConfidence: options.minConfidence ?? 0.42,
    roi,
  });
}

export async function disposeOcrEngine() {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  const client = workerProxy;
  const worker = rawWorker;
  workerProxy = null;
  rawWorker = null;
  warmupPromise = null;
  lastStatus = { ready: false, warming: false, backend: 'idle', warmupMs: 0 };

  try {
    await client?.dispose?.();
  } catch {
    // ignore
  }
  try {
    client?.[Comlink.releaseProxy]?.();
  } catch {
    // ignore
  }
  try {
    worker?.terminate?.();
  } catch {
    // ignore
  }
}

export async function preloadOcrAssets(onProgress) {
  if (typeof caches === 'undefined') {
    await warmupOcrEngine();
    onProgress?.(100);
    return { cachedCount: OCR_STATIC_ASSETS.length, total: OCR_STATIC_ASSETS.length };
  }
  const cache = await caches.open(OCR_ASSET_CACHE);
  let done = 0;
  for (const url of OCR_STATIC_ASSETS) {
    const existing = await cache.match(url);
    if (!existing) {
      await cache.add(url);
    }
    done++;
    onProgress?.(Math.round((done / OCR_STATIC_ASSETS.length) * 90));
  }
  await warmupOcrEngine();
  onProgress?.(100);
  return { cachedCount: done, total: OCR_STATIC_ASSETS.length };
}

export async function getOcrAssetsCacheStatus() {
  if (typeof caches === 'undefined') {
    return { ready: lastStatus.ready, cached: 0, total: OCR_STATIC_ASSETS.length, bytes: 0 };
  }
  try {
    const cache = await caches.open(OCR_ASSET_CACHE);
    const keys = await cache.keys();
    let bytes = 0;
    for (const req of keys) {
      const match = await cache.match(req);
      const len = Number(match?.headers?.get('content-length') || 0);
      if (len > 0) {
        bytes += len;
      } else if (match) {
        const buf = await match.clone().arrayBuffer().catch(() => null);
        if (buf) bytes += buf.byteLength;
      }
    }
    const coreCached = keys.some((r) => r.url.includes('ch_PP-OCRv4_det_infer.onnx')) &&
      keys.some((r) => r.url.includes('ch_PP-OCRv4_rec_infer.onnx'));
    return {
      ready: coreCached || lastStatus.ready,
      cached: keys.length,
      total: OCR_STATIC_ASSETS.length,
      bytes,
    };
  } catch {
    return { ready: lastStatus.ready, cached: 0, total: OCR_STATIC_ASSETS.length, bytes: 0 };
  }
}

export async function clearOcrAssetsCache() {
  await disposeOcrEngine();
  if (typeof caches !== 'undefined') {
    await caches.delete(OCR_ASSET_CACHE).catch(() => false);
  }
}
