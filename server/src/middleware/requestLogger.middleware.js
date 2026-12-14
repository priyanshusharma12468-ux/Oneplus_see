import crypto from 'node:crypto';
import { logger } from '../utils/logger.js';

export function requestLoggerMiddleware(req, res, next) {
  const supplied = req.headers['x-request-id'];
  const requestId = typeof supplied==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(supplied)
    ? supplied : crypto.randomUUID();
  const startedAt = Date.now();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    logger.info('http_request', {
      requestId,
      method: req.method,
      path: req.path.replace(/\/seethrough\/mesh\/[a-f0-9]{32}$/, '/seethrough/mesh/:job'),
      statusCode: res.statusCode,
      durationMs: Date.now() - startedAt,
      userId: req.user?.id?.startsWith('guest:') ? null : req.user?.id || null,
    });
  });

  next();
}
