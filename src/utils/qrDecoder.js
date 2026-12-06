import jsQR from 'jsqr';

export function extractSafeHttpUrl(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();

  // Direct URL or bare domain match
  const urlMatch = trimmed.match(/(https?:\/\/[^\s"'<>]+|www\.[^\s"'<>]+)/i);
  const candidate = urlMatch ? urlMatch[0] : trimmed;

  try {
    const normalized = /^https?:\/\//i.test(candidate)
      ? candidate
      : /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(candidate)
      ? `https://${candidate}`
      : null;

    if (!normalized) return null;
    const parsed = new URL(normalized);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

async function loadImageElement(source) {
  if (typeof source === 'string') {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (!source.startsWith('data:') && !source.startsWith('blob:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = source;
    });
  }

  const objectUrl = URL.createObjectURL(source);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode image'));
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function tryJsQrOnRegion(img, sx, sy, sw, sh, maxSize, enhanceContrast = false) {
  const scale = Math.min(1, maxSize / Math.max(sw, sh));
  const width = Math.max(32, Math.round(sw * scale));
  const height = Math.max(32, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);

  if (enhanceContrast) {
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const boosted = lum > 125 ? 255 : lum < 95 ? 0 : (lum - 95) * 8.5;
      data[i] = boosted;
      data[i + 1] = boosted;
      data[i + 2] = boosted;
    }
  }

  const decoded = jsQR(imageData.data, width, height, {
    inversionAttempts: 'attemptBoth',
  });
  return decoded?.data || null;
}

/**
 * Decodes QR codes / barcodes from a File or image URL using native BarcodeDetector
 * when available plus multi-pass jsQR (full frame, center crop, high-contrast).
 */
export async function decodeQrFromImage(source) {
  if (!source) return null;

  try {
    const img = await loadImageElement(source);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return null;

    // 1. Try native BarcodeDetector first if supported
    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      try {
        const detector = new window.BarcodeDetector({
          formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'upc_a', 'aztec', 'data_matrix'],
        });
        const detected = await detector.detect(img);
        if (Array.isArray(detected) && detected[0]?.rawValue) {
          const rawValue = detected[0].rawValue.trim();
          return {
            rawValue,
            format: detected[0].format || 'qr_code',
            url: extractSafeHttpUrl(rawValue),
          };
        }
      } catch {
        // Fall through to jsQR
      }
    }

    // 2. Multi-pass jsQR: full image, center crop (common when pointing camera at a screen), high contrast
    const passes = [
      [0, 0, w, h, 1000, false],
      [Math.round(w * 0.15), Math.round(h * 0.1), Math.round(w * 0.7), Math.round(h * 0.7), 900, false],
      [0, 0, w, h, 900, true],
      [Math.round(w * 0.15), Math.round(h * 0.1), Math.round(w * 0.7), Math.round(h * 0.7), 900, true],
    ];

    for (const [sx, sy, sw, sh, maxSize, contrast] of passes) {
      const value = tryJsQrOnRegion(img, sx, sy, sw, sh, maxSize, contrast);
      if (value) {
        const rawValue = value.trim();
        return {
          rawValue,
          format: 'qr_code',
          url: extractSafeHttpUrl(rawValue),
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}
