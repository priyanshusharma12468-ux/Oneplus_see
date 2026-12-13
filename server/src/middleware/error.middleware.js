import multer from 'multer';
import { isApiError } from '../utils/apiError.js';
import { sendError } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

export function notFoundMiddleware(req, res) {
  return sendError(res, {
    statusCode: 404,
    code: 'NOT_FOUND',
    message: 'Route not found.',
    requestId: req.requestId,
  });
}

// eslint-disable-next-line no-unused-vars
export function errorMiddleware(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, {
        statusCode: 413,
        code: 'FILE_TOO_LARGE',
        message: 'Uploaded image exceeds the maximum file size limit.',
        requestId: req.requestId,
      });
    }
    return sendError(res, {
      statusCode: 400,
      code: 'UPLOAD_ERROR',
      message: err.message,
      requestId: req.requestId,
    });
  }

  if (isApiError(err)) {
    return sendError(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.statusCode >= 500 ? 'Service unavailable. Please try again shortly.' : err.message,
      details: err.statusCode >= 500 ? null : err.details || null,
      requestId: req.requestId,
    });
  }

  logger.error('unhandled_server_error', {
    requestId: req.requestId,
    name: err?.name || 'Error',
    stack: process.env.NODE_ENV === 'development' ? err?.stack : undefined,
  });

  return sendError(res, {
    statusCode: 500,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An internal server error occurred.',
    requestId: req.requestId,
  });
}
