import {resizeImage} from '../performance/resize.js';
import {processUpload} from '../performance/capture.js';
export const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

export const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB client input limit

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
import {markPrepared} from '../performance/scanMetrics.js';

export async function optimizeImageForUpload(file,options={}){
  const start=performance.now();
  const result=await prepare(file,options);
  markPrepared(result,performance.now()-start);
  return result;
}

async function prepare(file, { maxDimension = 1600, quality = 0.9, signal } = {}) {
  if(signal?.aborted)return null;
  const mime = resolveImageMime(file);
  const normalizedFile =
    file.type === mime ? file : new File([file], file.name || 'capture.jpg', { type: mime, lastModified: Date.now() });

  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
    return normalizedFile;
  }
  // Re-encode even small photos to strip EXIF location data.

  try {
    const result=await processUpload(normalizedFile,mime,maxDimension,quality,signal);
    if(signal?.aborted)return null;
    if(result)return result;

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

    return await resizeImage(img,normalizedFile,mime,maxDimension,quality,false,signal);
  } catch {
    return signal?.aborted ? null : normalizedFile;
  }
}
