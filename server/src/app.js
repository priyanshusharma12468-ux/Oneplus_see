import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config } from './config/env.js';
import { errorMiddleware, notFoundMiddleware } from './middleware/error.middleware.js';
import { generalRateLimiter } from './middleware/rateLimit.middleware.js';
import { requestLoggerMiddleware } from './middleware/requestLogger.middleware.js';
import apiRoutes from './routes/index.js';
import { downloadApk } from './routes/apk.js';
import { ApiError } from './utils/apiError.js';

const LAN_DEV_ORIGIN_RE =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|[a-z0-9-]+\.local)(:\d+)?$/i;

function isAllowedVercelOrigin(origin) {
  if (process.env.VERCEL !== '1') return false;
  if (origin === 'https://osee-ai-jade.vercel.app') return true;
  if (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) return true;
  if (
    process.env.VERCEL_PROJECT_PRODUCTION_URL &&
    origin === `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  ) {
    return true;
  }
  return false;
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use('/api', (_req,res,next)=>{
    res.set('Cache-Control','private, no-store');
    next();
  });

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (origin === 'https://localhost' || config.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        if (config.NODE_ENV === 'development' && LAN_DEV_ORIGIN_RE.test(origin)) {
          return callback(null, true);
        }
        if (isAllowedVercelOrigin(origin)) {
          return callback(null, true);
        }
        return callback(new ApiError(403, 'CORS_FORBIDDEN', `Origin ${origin} is not allowed by CORS.`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      exposedHeaders: ['X-Luminous-Usage'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Job-Id', 'X-Luminous-Guest'],
    })
  );

  app.use(requestLoggerMiddleware);
  app.use(generalRateLimiter);
  app.use(express.json({ limit: '1mb' }));

  app.get('/releases/:hash.apk', downloadApk);
  app.use('/api', apiRoutes);

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}
