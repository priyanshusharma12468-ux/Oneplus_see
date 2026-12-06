export const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

export const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB client input limit
const SAFE_UPLOAD_BYTES = 3.5 * 1024 * 1024; // Stay safely under Vercel's 4.5 MB serverless body limit

const EXTENSION_MIME_MAP = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

function resolveImageMime(file) {
  const raw = (file?.type || '').toLowerCase();
  if (raw === 'image/jpg') return 'image/jpeg';
  if (ACCEPTED_IMAGE_TYPES.includes(raw)) return raw;
  const ext = (file?.name || '').split('.').pop()?.toLowerCase() || '';
  return EXTENSION_MIME_MAP[ext] || raw;
}

export function validateImageFile(file) {
  if (!file) {
    return { valid: false, error: 'No image file was selected.' };
  }

  const mime = resolveImageMime(file);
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
 * so mobile connections stay fast and stay under serverless payload limits.
 */
export async function optimizeImageForUpload(file, { maxDimension = 1200, quality = 0.84 } = {}) {
  const mime = resolveImageMime(file);
  const normalizedFile =
    file.type === mime ? file : new File([file], file.name || 'capture.jpg', { type: mime, lastModified: Date.now() });

  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
    return normalizedFile;
  }
  // Skip small files (< 250 KB)
  if (normalizedFile.size <= 250 * 1024) {
    return normalizedFile;
  }

  try {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.readAsDataURL(normalizedFile);
    });

    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image'));
      el.src = dataUrl;
    });

    const attempts = [
      { dim: maxDimension, type: mime === 'image/png' ? 'image/png' : 'image/jpeg', q: quality },
      { dim: maxDimension, type: 'image/jpeg', q: 0.82 },
      { dim: 960, type: 'image/jpeg', q: 0.72 },
    ];

    for (const attempt of attempts) {
      const scale = Math.min(1, attempt.dim / Math.max(img.width, img.height));
      if (scale >= 1 && normalizedFile.size <= 1.5 * 1024 * 1024 && attempt.type === mime) {
        return normalizedFile;
      }

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return normalizedFile;

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, attempt.type, attempt.q)
      );

      if (blob && blob.size <= SAFE_UPLOAD_BYTES && (blob.size < normalizedFile.size || normalizedFile.size > SAFE_UPLOAD_BYTES)) {
        const nextName = normalizedFile.name.replace(/\.[^.]+$/, attempt.type === 'image/png' ? '.png' : '.jpg');
        return new File([blob], nextName, { type: attempt.type, lastModified: Date.now() });
      }
    }

    return normalizedFile;
  } catch {
    return normalizedFile;
  }
}
