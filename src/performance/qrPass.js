import jsQR from 'jsqr';
export function tryJsQrOnRegion(img, sx, sy, sw, sh, maxSize, enhanceContrast = false) {
  const scale = Math.min(1, maxSize / Math.max(sw, sh));
  const width = Math.max(32, Math.round(sw * scale));
  const height = Math.max(32, Math.round(sh * scale));

  const canvas = typeof document==='undefined'?new OffscreenCanvas(width,height):document.createElement('canvas');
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
