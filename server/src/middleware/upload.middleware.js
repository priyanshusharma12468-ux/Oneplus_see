import multer from 'multer';
import { ALLOWED_IMAGE_MIME_TYPES } from '../config/constants.js';
import { config } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';

const storage = multer.memoryStorage();

export const uploadImageMiddleware = multer({
  storage,
  limits: {
    fileSize: config.MAX_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter(req, file, cb) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new ApiError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Unsupported file type. Upload JPEG, PNG, WebP, or HEIC images.'
        )
      );
    }
    return cb(null, true);
  },
}).single('image');

export function optionalUploadImageMiddleware(req, res, next) {
  if (req.is('multipart/form-data')) {
    return uploadImageMiddleware(req, res, next);
  }
  return next();
}
