import { normalizeCacheText } from './cache.js';

export const TRACK_GRID_W = 96;
export const TRACK_GRID_H = 128;

/**
 * Downsamples RGBA pixel buffer to a compact grayscale luma grid (0..255).
 */
export function rgbaToLumaGrid(rgba, srcW, srcH, dstW = TRACK_GRID_W, dstH = TRACK_GRID_H) {
  const out = new Uint8Array(dstW * dstH);
  if (!rgba || !srcW || !srcH) return out;
  const rx = srcW / dstW;
  const ry = srcH / dstH;
  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(srcH - 1, (y * ry) | 0);
    const rowOff = sy * srcW;
    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(srcW - 1, (x * rx) | 0);
      const p = (rowOff + sx) * 4;
      out[y * dstW + x] = ((rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8) & 0xff;
    }
  }
  return out;
}

/**
 * Computes normalized visual scene difference (0..1) and active-block fraction.
 */
export function computeSceneDifference(gridA, gridB) {
  if (!gridA || !gridB || gridA.length !== gridB.length || !gridA.length) {
    return { mad: 1, changedRatio: 1 };
  }
  let diffSum = 0;
  let changed = 0;
  const len = gridA.length;
  for (let i = 0; i < len; i++) {
    const d = Math.abs(gridA[i] - gridB[i]);
    diffSum += d;
    if (d > 18) changed++;
  }
  return {
    mad: diffSum / (len * 255),
    changedRatio: changed / len,
  };
}

/**
 * Coarse-to-fine SAD block matching for global camera pan/shift between frames.
 * Returns normalized translation { dx, dy, confidence } in [0..1] screen coordinates.
 */
export function estimateGlobalMotion(prevGrid, currGrid, gw = TRACK_GRID_W, gh = TRACK_GRID_H, maxShift = 9) {
  if (!prevGrid || !currGrid || prevGrid.length !== currGrid.length) {
    return { dx: 0, dy: 0, confidence: 0 };
  }
  const margin = maxShift + 6;
  const x0 = margin;
  const x1 = gw - margin;
  const y0 = margin;
  const y1 = gh - margin;
  if (x1 <= x0 || y1 <= y0) return { dx: 0, dy: 0, confidence: 0 };

  let bestDx = 0;
  let bestDy = 0;

  // Compute zero-shift reference SAD first
  let sampleCount = 0;
  let zeroSad = 0;
  for (let y = y0; y < y1; y += 2) {
    const row = y * gw;
    for (let x = x0; x < x1; x += 2) {
      zeroSad += Math.abs(prevGrid[row + x] - currGrid[row + x]);
      sampleCount++;
    }
  }
  if (!sampleCount) return { dx: 0, dy: 0, confidence: 0 };
  let bestSad = zeroSad / sampleCount;

  // Coarse 2-px search
  for (let dy = -maxShift; dy <= maxShift; dy += 2) {
    for (let dx = -maxShift; dx <= maxShift; dx += 2) {
      if (dx === 0 && dy === 0) continue;
      let sad = 0;
      for (let y = y0; y < y1; y += 2) {
        const pRow = y * gw;
        const cRow = (y + dy) * gw;
        for (let x = x0; x < x1; x += 2) {
          sad += Math.abs(prevGrid[pRow + x] - currGrid[cRow + x + dx]);
        }
      }
      sad /= sampleCount;
      if (sad < bestSad) {
        bestSad = sad;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  // Fine 1-px refinement around coarse winner
  const cx = bestDx;
  const cy = bestDy;
  for (let dy = cy - 1; dy <= cy + 1; dy++) {
    for (let dx = cx - 1; dx <= cx + 1; dx++) {
      if (Math.abs(dx) > maxShift || Math.abs(dy) > maxShift) continue;
      let sad = 0;
      for (let y = y0; y < y1; y += 2) {
        const pRow = y * gw;
        const cRow = (y + dy) * gw;
        for (let x = x0; x < x1; x += 2) {
          sad += Math.abs(prevGrid[pRow + x] - currGrid[cRow + x + dx]);
        }
      }
      sad /= sampleCount;
      if (sad < bestSad) {
        bestSad = sad;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  const confidence = bestSad < 28 ? Math.max(0.1, 1 - bestSad / 32) : 0.05;
  return {
    dx: bestDx / gw,
    dy: bestDy / gh,
    confidence,
  };
}

function samplePatch(grid, gw, gh, cxPx, cyPx, halfSize = 4) {
  const size = halfSize * 2;
  const patch = new Float32Array(size * size);
  let mean = 0;
  let k = 0;
  for (let oy = -halfSize; oy < halfSize; oy++) {
    const py = Math.max(0, Math.min(gh - 1, cyPx + oy));
    const row = py * gw;
    for (let ox = -halfSize; ox < halfSize; ox++) {
      const px = Math.max(0, Math.min(gw - 1, cxPx + ox));
      const val = grid[row + px];
      patch[k++] = val;
      mean += val;
    }
  }
  mean /= patch.length;
  let normSq = 0;
  for (let i = 0; i < patch.length; i++) {
    const v = patch[i] - mean;
    patch[i] = v;
    normSq += v * v;
  }
  return {
    patch,
    norm: Math.sqrt(normSq),
  };
}

function nccScore(tmpl, grid, gw, gh, cxPx, cyPx, halfSize = 4) {
  if (!tmpl || tmpl.norm < 12) return 0.72; // uniform patch falls back to global flow
  const cand = samplePatch(grid, gw, gh, cxPx, cyPx, halfSize);
  if (cand.norm < 8) return 0;
  let dot = 0;
  for (let i = 0; i < tmpl.patch.length; i++) {
    dot += tmpl.patch[i] * cand.patch[i];
  }
  return dot / (tmpl.norm * cand.norm);
}

function rectIoU(a, b) {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  if (x1 <= x0 || y1 <= y0) return 0;
  const inter = (x1 - x0) * (y1 - y0);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

function translateRectAndBox(track, dx, dy, scaleFactor = 1) {
  const cx = track.rect.x + track.rect.w / 2;
  const cy = track.rect.y + track.rect.h / 2;
  const nextCx = cx + dx;
  const nextCy = cy + dy;

  const w = track.rect.w * scaleFactor;
  const h = track.rect.h * scaleFactor;
  track.rect = {
    x: nextCx - w / 2,
    y: nextCy - h / 2,
    w,
    h,
  };
  if (Array.isArray(track.box)) {
    track.box = track.box.map(([px, py]) => [
      nextCx + (px - cx) * scaleFactor,
      nextCy + (py - cy) * scaleFactor,
    ]);
  }
}

export class TextTrackerEngine {
  constructor() {
    this.tracks = [];
    this.prevGrid = null;
    this.lastOcrGrid = null;
    this.lastOcrTime = 0;
    this.cumulativeDrift = 0;
    this.nextId = 1;
  }

  reset() {
    this.tracks = [];
    this.prevGrid = null;
    this.lastOcrGrid = null;
    this.lastOcrTime = 0;
    this.cumulativeDrift = 0;
  }

  hasTracks() {
    return this.tracks.length > 0;
  }

  getTracks() {
    return this.tracks;
  }

  /**
   * High-frequency visual tracking step (15-60 FPS).
   * Returns { tracks, needsRedetect, sceneDiff, globalMotion }.
   */
  updateFrame(currGrid, now = Date.now(), gw = TRACK_GRID_W, gh = TRACK_GRID_H) {
    if (!currGrid) {
      return { tracks: this.tracks, needsRedetect: false, sceneDiff: null, globalMotion: null };
    }

    const ocrDiff = this.lastOcrGrid
      ? computeSceneDifference(this.lastOcrGrid, currGrid)
      : { mad: 1, changedRatio: 1 };

    if (!this.prevGrid || !this.tracks.length) {
      this.prevGrid = currGrid;
      return {
        tracks: this.tracks,
        needsRedetect: ocrDiff.changedRatio > 0.12 || !this.lastOcrGrid,
        sceneDiff: ocrDiff,
        globalMotion: { dx: 0, dy: 0, confidence: 1 },
      };
    }

    const motion = estimateGlobalMotion(this.prevGrid, currGrid, gw, gh, 9);
    const stepShift = Math.hypot(motion.dx, motion.dy);
    this.cumulativeDrift += stepShift;

    const kept = [];
    let lostTracks = 0;

    for (const track of this.tracks) {
      const cx = track.rect.x + track.rect.w / 2;
      const cy = track.rect.y + track.rect.h / 2;

      const predCxPx = Math.round((cx + motion.dx) * gw);
      const predCyPx = Math.round((cy + motion.dy) * gh);

      let bestX = predCxPx;
      let bestY = predCyPx;
      let bestNcc = -1;

      if (track.template && track.template.norm >= 12) {
        const searchR = 3;
        for (let oy = -searchR; oy <= searchR; oy++) {
          for (let ox = -searchR; ox <= searchR; ox++) {
            const score = nccScore(track.template, currGrid, gw, gh, predCxPx + ox, predCyPx + oy, 4);
            if (score > bestNcc) {
              bestNcc = score;
              bestX = predCxPx + ox;
              bestY = predCyPx + oy;
            }
          }
        }
      } else {
        bestNcc = Math.max(0.65, motion.confidence);
      }

      const rawDx = bestX / gw - cx;
      const rawDy = bestY / gh - cy;
      // Smooth exponential dampening to eliminate 1px shimmer while camera is steady
      const dx = Math.abs(rawDx) < 0.004 ? rawDx * 0.35 : rawDx;
      const dy = Math.abs(rawDy) < 0.004 ? rawDy * 0.35 : rawDy;

      translateRectAndBox(track, dx, dy, 1);

      // Update patch template smoothly if match is strong
      if (bestNcc >= 0.6) {
        const updatedCx = Math.round((track.rect.x + track.rect.w / 2) * gw);
        const updatedCy = Math.round((track.rect.y + track.rect.h / 2) * gh);
        track.template = samplePatch(currGrid, gw, gh, updatedCx, updatedCy, 4);
        track.misses = 0;
        track.lastSeenAt = now;
      } else {
        track.misses = (track.misses || 0) + 1;
      }

      track.nccScore = bestNcc;
      track.trackConfidence = Math.max(0, Math.min(1, bestNcc));

      const nextCx = track.rect.x + track.rect.w / 2;
      const nextCy = track.rect.y + track.rect.h / 2;
      const outOfBounds = nextCx < -0.06 || nextCx > 1.06 || nextCy < -0.06 || nextCy > 1.06;
      const staleTooLong = track.misses >= 6 && now - track.lastSeenAt > 1400;

      if (outOfBounds || staleTooLong || bestNcc < 0.25) {
        lostTracks++;
        continue;
      }
      kept.push(track);
    }

    this.tracks = kept;
    this.prevGrid = currGrid;

    const needsRedetect =
      ocrDiff.changedRatio > 0.22 ||
      ocrDiff.mad > 0.095 ||
      this.cumulativeDrift > 0.14 ||
      lostTracks > 0 ||
      this.tracks.length === 0;

    return {
      tracks: this.tracks,
      needsRedetect,
      sceneDiff: ocrDiff,
      globalMotion: motion,
    };
  }

  /**
   * Reconciles new OCR detections with existing tracked regions so already-translated
   * text stays intact without flicker or redundant translation API calls.
   * Returns { tracks, newOrChanged }.
   */
  reconcileDetections(ocrRegions, currGrid, { sourceLang = 'auto', targetLang = 'en', now = Date.now(), gw = TRACK_GRID_W, gh = TRACK_GRID_H } = {}) {
    this.lastOcrGrid = currGrid || this.prevGrid;
    if (!this.prevGrid && currGrid) this.prevGrid = currGrid;
    this.lastOcrTime = now;
    this.cumulativeDrift = 0;

    const prevTracks = [...this.tracks];
    const usedPrev = new Set();
    const nextTracks = [];
    const newOrChanged = [];

    for (const region of ocrRegions || []) {
      const norm = normalizeCacheText(region.text);
      if (!norm) continue;

      let bestMatchIdx = -1;
      let bestMatchScore = 0;

      for (let i = 0; i < prevTracks.length; i++) {
        if (usedPrev.has(i)) continue;
        const prev = prevTracks[i];
        const prevNorm = prev.normalizedText;
        const iou = rectIoU(prev.rect, region.rect);
        const sameText = prevNorm === norm;
        const closeCenter =
          Math.hypot(
            prev.rect.x + prev.rect.w / 2 - (region.rect.x + region.rect.w / 2),
            prev.rect.y + prev.rect.h / 2 - (region.rect.y + region.rect.h / 2),
          ) < 0.18;

        const score = (sameText && closeCenter ? 0.85 : 0) + iou * 0.7;
        if (score > bestMatchScore && (iou >= 0.18 || (sameText && closeCenter))) {
          bestMatchScore = score;
          bestMatchIdx = i;
        }
      }

      const cxPx = Math.round((region.rect.x + region.rect.w / 2) * gw);
      const cyPx = Math.round((region.rect.y + region.rect.h / 2) * gh);
      const template = currGrid ? samplePatch(currGrid, gw, gh, cxPx, cyPx, 4) : null;

      if (bestMatchIdx >= 0) {
        usedPrev.add(bestMatchIdx);
        const prev = prevTracks[bestMatchIdx];
        const sameTextAndTarget =
          prev.normalizedText === norm && prev.sourceLang === sourceLang && prev.targetLang === targetLang && prev.translated;

        // Exponential box smoothing to stabilize bounding box jitter across OCR ticks
        const blend = 0.55;
        const smoothedRect = {
          x: prev.rect.x * (1 - blend) + region.rect.x * blend,
          y: prev.rect.y * (1 - blend) + region.rect.y * blend,
          w: prev.rect.w * (1 - blend) + region.rect.w * blend,
          h: prev.rect.h * (1 - blend) + region.rect.h * blend,
        };

        const merged = {
          ...prev,
          text: region.text,
          normalizedText: norm,
          confidence: region.confidence,
          rect: smoothedRect,
          box: region.box,
          angleRad: region.angleRad ?? prev.angleRad,
          bgColor: region.bgColor || prev.bgColor,
          fgColor: region.fgColor || prev.fgColor,
          isDarkSurface: region.isDarkSurface ?? prev.isDarkSurface,
          sourceLang,
          targetLang,
          translated: sameTextAndTarget ? prev.translated : '',
          provider: sameTextAndTarget ? prev.provider : '',
          misses: 0,
          trackConfidence: 1,
          lastSeenAt: now,
          template: template || prev.template,
        };
        nextTracks.push(merged);
        if (!sameTextAndTarget) {
          newOrChanged.push(merged);
        }
      } else {
        const created = {
          id: `tr-${this.nextId++}`,
          text: region.text,
          normalizedText: norm,
          confidence: region.confidence,
          rect: region.rect,
          box: region.box,
          angleRad: region.angleRad || 0,
          bgColor: region.bgColor || 'rgba(18, 22, 31, 0.9)',
          fgColor: region.fgColor || '#f8fafc',
          isDarkSurface: region.isDarkSurface ?? true,
          sourceLang,
          targetLang,
          translated: '',
          provider: '',
          misses: 0,
          trackConfidence: 1,
          createdAt: now,
          lastSeenAt: now,
          template,
        };
        nextTracks.push(created);
        newOrChanged.push(created);
      }
    }

    // Keep recently seen unmatched tracks briefly (up to 900ms) so momentary OCR miss doesn't blink out
    for (let i = 0; i < prevTracks.length; i++) {
      if (usedPrev.has(i)) continue;
      const stale = prevTracks[i];
      if (stale.translated && now - stale.lastSeenAt < 900 && (stale.misses || 0) < 3) {
        stale.misses = (stale.misses || 0) + 1;
        nextTracks.push(stale);
      }
    }

    this.tracks = nextTracks;
    return {
      tracks: this.tracks,
      newOrChanged,
    };
  }

  /**
   * Progressive in-place translation patch from Cache / Chrome Translator / Cloud fallback.
   */
  applyTranslationUpdate(trackId, { translated, sourceLang, provider }) {
    const target = this.tracks.find((t) => t.id === trackId);
    if (!target) return null;
    target.translated = translated;
    if (sourceLang && sourceLang !== 'auto') target.sourceLang = sourceLang;
    if (provider) target.provider = provider;
    target.translatedAt = Date.now();
    return target;
  }
}
