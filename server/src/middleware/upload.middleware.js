import multer from 'multer';
import { ALLOWED_IMAGE_MIME_TYPES } from '../config/constants.js';
import { config } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';

const storage = multer.memoryStorage();

function imageUpload(files) {
  return multer({
    storage,
    limits: {
      fileSize: config.MAX_UPLOAD_BYTES,
      files,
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
  });
}

export const simulationUpload = imageUpload(3).fields([
  { name: 'image', maxCount: 1 },
  { name: 'mask', maxCount: 1 },
  { name: 'reference', maxCount: 1 },
]);

const uploadFields = imageUpload(2).fields([
  { name: 'image', maxCount: 1 },
  { name: 'secondImage', maxCount: 1 },
]);

export function uploadImageMiddleware(req, res, next) {
  uploadFields(req, res, (err) => {
    if (err) return next(err);
    if (req.files && !req.file) {
      req.file = req.files.image?.[0] || null;
      req.secondFile = req.files.secondImage?.[0] || null;
    }
    return next();
  });
}

export function optionalUploadImageMiddleware(req, res, next) {
  if (req.is('multipart/form-data')) {
    return uploadImageMiddleware(req, res, next);
  }
  return next();
}
