import * as Comlink from 'comlink';
import Ocr, { FileUtilsBase, ImageRawBase, registerBackend } from '@gutenye/ocr-common';
import * as ort from 'onnxruntime-web';

const MODEL_PATHS = {
  detectionPath: '/ocr/ch_PP-OCRv4_det_infer.onnx',
  recognitionPath: '/ocr/ch_PP-OCRv4_rec_infer.onnx',
  dictionaryPath: '/ocr/ppocr_keys_v1.txt',
};

class WorkerFileUtils extends FileUtilsBase {
  static async read(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to fetch OCR asset: ${url} (${res.status})`);
    return await res.text();
  }
}

class WorkerImageRaw extends ImageRawBase {
  #canvas;
  #ctx;

  static async open(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to open image: ${url}`);
    const blob = await res.blob();
    const bitmap = await createImageBitmap(blob);
    try {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0);
      const imageData = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      return new WorkerImageRaw({
        data: imageData.data,
        width: imageData.width,
        height: imageData.height,
      });
    } finally {
      bitmap.close();
    }
  }

  constructor({ data, width, height }) {
    const clamped = data instanceof Uint8ClampedArray ? data : Uint8ClampedArray.from(data);
    super({ data: clamped, width, height });
    this.data = clamped;
    this.width = width;
    this.height = height;
    this.#canvas = new OffscreenCanvas(Math.max(1, width), Math.max(1, height));
    this.#ctx = this.#canvas.getContext('2d', { willReadFrequently: true });
    this.#ctx.putImageData(new ImageData(clamped, width, height), 0, 0);
  }

  async resize({ width, height }) {
    if (width === undefined && height === undefined) {
      throw new Error('WorkerImageRaw.resize requires width or height');
    }
    const newWidth = Math.max(1, Math.round(width || (this.width / this.height) * height));
    const newHeight = Math.max(1, Math.round(height || (this.height / this.width) * width));
    if (newWidth === this.width && newHeight === this.height) return this;
    const nextCanvas = new OffscreenCanvas(newWidth, newHeight);
    const nextCtx = nextCanvas.getContext('2d', { willReadFrequently: true });
    nextCtx.imageSmoothingEnabled = true;
    nextCtx.imageSmoothingQuality = 'medium';
    nextCtx.drawImage(this.#canvas, 0, 0, newWidth, newHeight);
    const imageData = nextCtx.getImageData(0, 0, newWidth, newHeight);
    this.#canvas = nextCanvas;
    this.#ctx = nextCtx;
    this.data = imageData.data;
    this.width = imageData.width;
    this.height = imageData.height;
    return this;
  }

  crop(sx, sy, sw, sh) {
    const x = Math.max(0, Math.min(this.width - 1, Math.round(sx)));
    const y = Math.max(0, Math.min(this.height - 1, Math.round(sy)));
    const w = Math.max(4, Math.min(this.width - x, Math.round(sw)));
    const h = Math.max(4, Math.min(this.height - y, Math.round(sh)));
    const cropCanvas = new OffscreenCanvas(w, h);
    const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
    cropCtx.drawImage(this.#canvas, x, y, w, h, 0, 0, w, h);
    const imageData = cropCtx.getImageData(0, 0, w, h);
    return new WorkerImageRaw({ data: imageData.data, width: w, height: h });
  }

  rotatedCrop(cx, cy, width, height, angleRad) {
    const outW = Math.max(4, Math.round(width));
    const outH = Math.max(4, Math.round(height));
    const cropCanvas = new OffscreenCanvas(outW, outH);
    const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
    cropCtx.save();
    cropCtx.translate(outW / 2, outH / 2);
    cropCtx.rotate(-angleRad);
    cropCtx.drawImage(this.#canvas, -cx, -cy);
    cropCtx.restore();
    const imageData = cropCtx.getImageData(0, 0, outW, outH);
    return new WorkerImageRaw({ data: imageData.data, width: outW, height: outH });
  }
}

/**
 * Pure-JS DBNet connected-component contour extractor with PCA oriented bounding quads
 * and rotated OffscreenCanvas cropping (replaces OpenCV + js-clipper without bundler issues).
 */
async function pureJsSplitIntoLineImages(probImage, sourceImage) {
  const w = probImage.width;
  const h = probImage.height;
  const data = probImage.data;
  const visited = new Uint8Array(w * h);
  const rx = sourceImage.width / w;
  const ry = sourceImage.height / h;
  const srcWrapper = sourceImage instanceof WorkerImageRaw
    ? sourceImage
    : new WorkerImageRaw({
        data: sourceImage.data,
        width: sourceImage.width,
        height: sourceImage.height,
      });

  const results = [];
  const queue = new Int32Array(w * h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x;
      if (visited[start] || data[start * 4] < 128) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;
      let sumX = 0;
      let sumY = 0;
      let sumXX = 0;
      let sumYY = 0;
      let sumXY = 0;

      while (head < tail) {
        const idx = queue[head++];
        const cx = idx % w;
        const cy = (idx / w) | 0;
        area++;
        sumX += cx;
        sumY += cy;
        sumXX += cx * cx;
        sumYY += cy * cy;
        sumXY += cx * cy;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        const left = idx - 1;
        const right = idx + 1;
        const up = idx - w;
        const down = idx + w;
        if (cx > 0 && !visited[left] && data[left * 4] >= 128) {
          visited[left] = 1;
          queue[tail++] = left;
        }
        if (cx + 1 < w && !visited[right] && data[right * 4] >= 128) {
          visited[right] = 1;
          queue[tail++] = right;
        }
        if (cy > 0 && !visited[up] && data[up * 4] >= 128) {
          visited[up] = 1;
          queue[tail++] = up;
        }
        if (cy + 1 < h && !visited[down] && data[down * 4] >= 128) {
          visited[down] = 1;
          queue[tail++] = down;
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw < 4 || bh < 3 || area < 10) continue;

      const pad = Math.max(2, Math.min(18, Math.round((area * 1.5) / (2 * (bw + bh)))));
      const mx = sumX / area;
      const my = sumY / area;
      const cxx = sumXX / area - mx * mx;
      const cyy = sumYY / area - my * my;
      const cxy = sumXY / area - mx * my;
      let theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
      if (Math.abs(theta) < 0.04) theta = 0;

      if (theta === 0) {
        const sx = Math.max(0, Math.round((minX - pad) * rx));
        const sy = Math.max(0, Math.round((minY - pad) * ry));
        const ex = Math.min(sourceImage.width, Math.round((maxX + 1 + pad) * rx));
        const ey = Math.min(sourceImage.height, Math.round((maxY + 1 + pad) * ry));
        const sw = ex - sx;
        const sh = ey - sy;
        if (sw <= 4 || sh <= 4) continue;

        results.push({
          box: [[sx, sy], [ex, sy], [ex, ey], [sx, ey]],
          image: srcWrapper.crop(sx, sy, sw, sh),
        });
      } else {
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        let uMin = Infinity;
        let uMax = -Infinity;
        let vMin = Infinity;
        let vMax = -Infinity;
        for (let k = 0; k < tail; k++) {
          const idx = queue[k];
          const px = (idx % w) - mx;
          const py = ((idx / w) | 0) - my;
          const u = cos * px + sin * py;
          const v = -sin * px + cos * py;
          if (u < uMin) uMin = u;
          if (u > uMax) uMax = u;
          if (v < vMin) vMin = v;
          if (v > vMax) vMax = v;
        }
        const halfU = ((uMax - uMin) / 2 + pad) * rx;
        const halfV = ((vMax - vMin) / 2 + pad) * ry;
        let rectW = halfU * 2;
        let rectH = halfV * 2;
        let cropAngle = theta;
        // Keep long side horizontal for PP-OCR recognition
        if (rectH > rectW * 1.35) {
          const tmp = rectW;
          rectW = rectH;
          rectH = tmp;
          cropAngle += Math.PI / 2;
        }
        const cxSrc = (mx + (cos * (uMin + uMax) / 2 - sin * (vMin + vMax) / 2)) * rx;
        const cySrc = (my + (sin * (uMin + uMax) / 2 + cos * (vMin + vMax) / 2)) * ry;
        if (rectW <= 4 || rectH <= 4) continue;

        const cA = Math.cos(cropAngle);
        const sA = Math.sin(cropAngle);
        const hw = rectW / 2;
        const hh = rectH / 2;
        const toPt = (lx, ly) => [
          Math.max(0, Math.min(sourceImage.width, Math.round(cxSrc + lx * cA - ly * sA))),
          Math.max(0, Math.min(sourceImage.height, Math.round(cySrc + lx * sA + ly * cA))),
        ];
        results.push({
          box: [toPt(-hw, -hh), toPt(hw, -hh), toPt(hw, hh), toPt(-hw, hh)],
          image: srcWrapper.rotatedCrop(cxSrc, cySrc, rectW, rectH, cropAngle),
        });
      }

      if (results.length >= 48) break;
    }
    if (results.length >= 48) break;
  }

  return results;
}

registerBackend({
  FileUtils: WorkerFileUtils,
  ImageRaw: WorkerImageRaw,
  InferenceSession: ort.InferenceSession,
  splitIntoLineImages: pureJsSplitIntoLineImages,
});

let ocrInstance = null;
let initPromise = null;
let activeBackend = 'uninitialized';

function configureOrtEnvironment() {
  ort.env.wasm.wasmPaths = '/ort/';
  ort.env.wasm.proxy = false;
  ort.env.wasm.numThreads = self.crossOriginIsolated
    ? Math.min(4, self.navigator?.hardwareConcurrency || 2)
    : 1;
}

async function createOcrSession() {
  configureOrtEnvironment();
  const hasWebGpu = Boolean(typeof navigator !== 'undefined' && navigator.gpu);
  const attempts = hasWebGpu ? ['webgpu', 'wasm'] : ['wasm'];

  let lastError = null;
  for (const provider of attempts) {
    try {
      const instance = await Ocr.create({
        models: MODEL_PATHS,
        onnxOptions: { executionProviders: [provider] },
      });
      activeBackend = provider;
      return instance;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('Unable to initialize PP-OCRv4 runtime');
}

async function getOcr() {
  if (ocrInstance) return ocrInstance;
  if (!initPromise) {
    initPromise = createOcrSession()
      .then((instance) => {
        ocrInstance = instance;
        return instance;
      })
      .catch((error) => {
        initPromise = null;
        throw error;
      });
  }
  return initPromise;
}

/**
 * Adaptive low-contrast stretch (skips already normal frames for near-zero overhead).
 */
function enhanceContrastIfNeeded(imageData) {
  const data = imageData.data;
  const totalPixels = imageData.width * imageData.height;
  if (!totalPixels) return;

  let sum = 0;
  let sumSq = 0;
  let minL = 255;
  let maxL = 0;
  const step = Math.max(1, Math.floor(totalPixels / 1500));

  for (let i = 0; i < totalPixels; i += step) {
    const p = i * 4;
    const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    sum += lum;
    sumSq += lum * lum;
    if (lum < minL) minL = lum;
    if (lum > maxL) maxL = lum;
  }

  const samples = Math.ceil(totalPixels / step);
  const mean = sum / samples;
  const std = Math.sqrt(Math.max(0, sumSq / samples - mean * mean));

  // Only stretch flat/dim frames where contrast helps DBNet find text contours
  if (std >= 34 || maxL - minL >= 180 || maxL - minL < 16) return;

  const scale = 235 / Math.max(24, maxL - minL);
  const len = data.length;
  for (let i = 0; i < len; i += 4) {
    data[i] = Math.min(255, Math.max(0, Math.round((data[i] - minL) * scale)));
    data[i + 1] = Math.min(255, Math.max(0, Math.round((data[i + 1] - minL) * scale)));
    data[i + 2] = Math.min(255, Math.max(0, Math.round((data[i + 2] - minL) * scale)));
  }
}

/**
 * Sample dominant surface background and high-contrast foreground colors along box perimeter.
 */
function sampleSurfaceColors(imageData, box, refW, refH) {
  const { width, height, data } = imageData;
  const sx = width / refW;
  const sy = height / refH;

  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  for (const [px, py] of box) {
    const x = px * sx;
    const y = py * sy;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const margin = 3;
  const x0 = Math.max(0, Math.floor(minX - margin));
  const x1 = Math.min(width - 1, Math.ceil(maxX + margin));
  const y0 = Math.max(0, Math.floor(minY - margin));
  const y1 = Math.min(height - 1, Math.ceil(maxY + margin));

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let samples = 0;

  const addPixel = (px, py) => {
    const idx = (py * width + px) * 4;
    rSum += data[idx];
    gSum += data[idx + 1];
    bSum += data[idx + 2];
    samples++;
  };

  const stepX = Math.max(1, Math.floor((x1 - x0) / 8));
  for (let x = x0; x <= x1; x += stepX) {
    addPixel(x, y0);
    addPixel(x, y1);
  }
  const stepY = Math.max(1, Math.floor((y1 - y0) / 4));
  for (let y = y0; y <= y1; y += stepY) {
    addPixel(x0, y);
    addPixel(x1, y);
  }

  if (!samples) {
    return { bgColor: 'rgba(18, 22, 31, 0.9)', fgColor: '#f8fafc', isDarkSurface: true };
  }

  const r = Math.round(rSum / samples);
  const g = Math.round(gSum / samples);
  const b = Math.round(bSum / samples);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  return {
    bgColor: `rgb(${r}, ${g}, ${b})`,
    fgColor: lum > 0.56 ? '#0f172a' : '#f8fafc',
    isDarkSurface: lum <= 0.56,
  };
}

function normalizeBoxMetrics(item, roi, refW, refH, imageData) {
  const box = item.box || [];
  if (box.length < 4 || !refW || !refH) return null;

  const normBox = box.map(([px, py]) => [
    Math.min(1, Math.max(0, roi.x + (px / refW) * roi.w)),
    Math.min(1, Math.max(0, roi.y + (py / refH) * roi.h)),
  ]);

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (const [nx, ny] of normBox) {
    if (nx < minX) minX = nx;
    if (nx > maxX) maxX = nx;
    if (ny < minY) minY = ny;
    if (ny > maxY) maxY = ny;
  }

  const dx = (normBox[1][0] - normBox[0][0]);
  const dy = (normBox[1][1] - normBox[0][1]);
  let angleRad = Math.atan2(dy, dx);
  // Keep text readable upright if orientation flips
  if (angleRad > Math.PI / 2) angleRad -= Math.PI;
  if (angleRad < -Math.PI / 2) angleRad += Math.PI;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const distFromCenter = Math.hypot(cx - 0.5, cy - 0.5);
  const colors = sampleSurfaceColors(imageData, box, refW, refH);

  return {
    text: String(item.text || '').trim(),
    confidence: Number((item.mean ?? 0.85).toFixed(3)),
    box: normBox,
    rect: {
      x: minX,
      y: minY,
      w: Math.max(0.02, maxX - minX),
      h: Math.max(0.015, maxY - minY),
    },
    angleRad,
    centerDistance: distFromCenter,
    ...colors,
  };
}

function sortPrioritizedRegions(regions) {
  return [...regions].sort((a, b) => {
    // Prioritize clear center-frame text while grouping vertically
    const scoreA = a.centerDistance * 0.45 - a.confidence * 0.25 + a.rect.y * 0.25;
    const scoreB = b.centerDistance * 0.45 - b.confidence * 0.25 + b.rect.y * 0.25;
    return scoreA - scoreB;
  });
}

const workerApi = {
  async warmup() {
    const start = performance.now();
    const ocr = await getOcr();
    // Run a tiny 64x32 warm-up pass so ONNX WebGPU/WASM shaders compile upfront
    const warmCanvas = new OffscreenCanvas(64, 32);
    const ctx = warmCanvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 64, 32);
    const warmData = ctx.getImageData(0, 0, 64, 32);
    await ocr.detect({ data: warmData.data, width: 64, height: 32 }).catch(() => null);
    return {
      ready: true,
      backend: activeBackend,
      warmupMs: Math.round(performance.now() - start),
    };
  },

  async recognizeBitmap(bitmap, options = {}) {
    const start = performance.now();
    const roi = {
      x: Math.max(0, Math.min(0.9, options.roi?.x ?? 0)),
      y: Math.max(0, Math.min(0.9, options.roi?.y ?? 0)),
      w: Math.max(0.1, Math.min(1, options.roi?.w ?? 1)),
      h: Math.max(0.1, Math.min(1, options.roi?.h ?? 1)),
    };
    roi.w = Math.min(roi.w, 1 - roi.x);
    roi.h = Math.min(roi.h, 1 - roi.y);

    const maxDim = Math.max(384, Math.min(1280, options.maxDim || 768));

    try {
      const sx = Math.round(roi.x * bitmap.width);
      const sy = Math.round(roi.y * bitmap.height);
      const sw = Math.max(16, Math.round(roi.w * bitmap.width));
      const sh = Math.max(16, Math.round(roi.h * bitmap.height));

      const scale = Math.min(1, maxDim / Math.max(sw, sh));
      const targetW = Math.max(32, Math.round(sw * scale));
      const targetH = Math.max(32, Math.round(sh * scale));

      const canvas = new OffscreenCanvas(targetW, targetH);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, targetW, targetH);

      const imageData = ctx.getImageData(0, 0, targetW, targetH);
      enhanceContrastIfNeeded(imageData);

      const ocr = await getOcr();
      const result = await ocr.detect({
        data: imageData.data,
        width: targetW,
        height: targetH,
      });

      const refW = result.resizedImageWidth || targetW;
      const refH = result.resizedImageHeight || targetH;

      const regions = [];
      for (const item of result.texts || []) {
        const text = String(item.text || '').trim();
        if (text.length < 2 && !/^[\p{L}\p{N}]$/u.test(text)) continue;
        if ((item.mean ?? 1) < (options.minConfidence ?? 0.42)) continue;
        const normalized = normalizeBoxMetrics(item, roi, refW, refH, imageData);
        if (normalized) regions.push(normalized);
      }

      return {
        regions: sortPrioritizedRegions(regions),
        backend: activeBackend,
        ocrMs: Math.round(performance.now() - start),
        frameSize: { width: targetW, height: targetH },
      };
    } finally {
      if (typeof bitmap?.close === 'function') {
        bitmap.close();
      }
    }
  },

  getStatus() {
    return {
      initialized: Boolean(ocrInstance),
      backend: activeBackend,
    };
  },

  async dispose() {
    ocrInstance = null;
    initPromise = null;
    activeBackend = 'disposed';
    return true;
  },
};

Comlink.expose(workerApi);
