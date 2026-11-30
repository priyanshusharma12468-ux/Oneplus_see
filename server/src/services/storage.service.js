import { config } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { ApiError } from '../utils/apiError.js';

export function buildUserStoragePath(userId, scanId, extension) {
  return `${userId}/${scanId}.${extension}`;
}

export function assertStorageOwnership(userId, storagePath) {
  if (!storagePath || !storagePath.startsWith(`${userId}/`)) {
    throw new ApiError(403, 'FORBIDDEN_STORAGE_ACCESS', 'You do not have access to this image.');
  }
}

export async function uploadScanImage({ userId, scanId, buffer, mimeType, extension }) {
  const supabase = getSupabaseAdmin();
  const storagePath = buildUserStoragePath(userId, scanId, extension);

  const { error } = await supabase.storage
    .from(config.SUPABASE_STORAGE_BUCKET)
    .upload(storagePath, buffer, {
      contentType: mimeType,
      upsert: false,
    });

  if (error) {
    throw new ApiError(502, 'STORAGE_UPLOAD_FAILED', `Failed to store image: ${error.message}`);
  }

  return storagePath;
}

export async function createSignedScanUrl(userId, storagePath, expiresInSeconds = 3600) {
  assertStorageOwnership(userId, storagePath);
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.storage
    .from(config.SUPABASE_STORAGE_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new ApiError(502, 'SIGNED_URL_FAILED', 'Failed to generate signed URL for image.');
  }

  return data.signedUrl;
}

export async function downloadScanImageBuffer(userId, storagePath) {
  assertStorageOwnership(userId, storagePath);
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.storage
    .from(config.SUPABASE_STORAGE_BUCKET)
    .download(storagePath);

  if (error || !data) {
    throw new ApiError(404, 'IMAGE_NOT_FOUND', 'Stored scan image could not be retrieved.');
  }

  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function deleteScanImage(userId, storagePath) {
  assertStorageOwnership(userId, storagePath);
  const supabase = getSupabaseAdmin();

  const { error } = await supabase.storage
    .from(config.SUPABASE_STORAGE_BUCKET)
    .remove([storagePath]);

  if (error) {
    throw new ApiError(502, 'STORAGE_DELETE_FAILED', `Failed to delete stored image: ${error.message}`);
  }
}
