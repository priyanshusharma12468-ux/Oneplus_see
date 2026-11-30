export const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

export const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateImageFile(file) {
  if (!file) {
    return { valid: false, error: 'No image file was selected.' };
  }

  const mime = (file.type || '').toLowerCase();
  if (!ACCEPTED_IMAGE_TYPES.includes(mime)) {
    return {
      valid: false,
      error: 'Unsupported format. Please choose a JPEG, PNG, WebP, or HEIC image.',
    };
  }

  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return {
      valid: false,
      error: 'Image is larger than 10 MB. Please select a smaller file.',
    };
  }

  return { valid: true, error: null };
}

/**
 * Compresses/resizes large JPEG/PNG/WebP images client-side before upload
 * so mobile connections stay fast while preserving detail for vision agents.
 */
export async function optimizeImageForUpload(file, { maxDimension = 1600, quality = 0.86 } = {}) {
  const mime = (file.type || '').toLowerCase();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
    return file;
  }
  // Skip small files (< 750 KB)
  if (file.size <= 750 * 1024) {
    return file;
  }

  try {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.readAsDataURL(file);
    });

    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image'));
      el.src = dataUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    if (scale >= 1 && file.size <= 2 * 1024 * 1024) {
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const outputType = mime === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, outputType, quality)
    );

    if (!blob || blob.size >= file.size) {
      return file;
    }

    const nextName = file.name.replace(/\.[^.]+$/, outputType === 'image/png' ? '.png' : '.jpg');
    return new File([blob], nextName, { type: outputType, lastModified: Date.now() });
  } catch {
    return file;
  }
}
