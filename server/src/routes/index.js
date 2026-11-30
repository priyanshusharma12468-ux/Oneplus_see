import { Router } from 'express';
import { config } from '../config/env.js';
import { sendSuccess } from '../utils/apiResponse.js';
import authRoutes from './auth.routes.js';
import scanRoutes from './scan.routes.js';
import aiRoutes from './ai.routes.js';
import libraryRoutes from './library.routes.js';

const router = Router();

router.get('/health', (req, res) => {
  return sendSuccess(res, {
    service: 'osee-ai-backend',
    status: 'ok',
    environment: config.NODE_ENV,
    integrations: {
      supabaseConfigured: config.isSupabaseConfigured,
      geminiConfigured: config.isGeminiConfigured,
    },
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/', scanRoutes);
router.use('/', aiRoutes);
router.use('/', libraryRoutes);

export default router;
