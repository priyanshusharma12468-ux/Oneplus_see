import { ALLOWED_IMAGE_MIME_TYPES, MIME_EXTENSION_MAP } from '../config/constants.js';
import { ApiError } from './apiError.js';

/**
 * Inspects file magic bytes to verify the uploaded buffer is genuinely an allowed image.
 */
export function detectImageMimeFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  // HEIC / HEIF: ISO BMFF "ftyp" at offset 4
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii').toLowerCase();
    if (['heic', 'heix', 'hevc', 'hevx'].includes(brand)) {
      return 'image/heic';
    }
    if (['mif1', 'msf1', 'heif'].includes(brand)) {
      return 'image/heif';
    }
  }

  return null;
}

export function validateUploadedImage(file, maxBytes) {
  if (!file) {
    throw new ApiError(400, 'IMAGE_REQUIRED', 'An image file is required for analysis.');
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
    throw new ApiError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'Unsupported image format. Please upload JPEG, PNG, WebP, or HEIC.'
    );
  }

  if (file.size > maxBytes) {
    throw new ApiError(
      413,
      'FILE_TOO_LARGE',
      `Image exceeds the maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`
    );
  }

  const detectedMime = detectImageMimeFromBuffer(file.buffer);
  if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
    throw new ApiError(
      400,
      'INVALID_IMAGE_SIGNATURE',
      'The uploaded file content does not match a supported image format.'
    );
  }

  return {
    mimeType: detectedMime,
    extension: MIME_EXTENSION_MAP[detectedMime] || 'bin',
    size: file.size,
  };
}
